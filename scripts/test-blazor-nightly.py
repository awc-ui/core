"""Offline checks for nightly release selection and trust boundaries."""
import importlib.util
import os
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("nightly", Path(__file__).with_name("blazor-nightly.py"))
nightly = importlib.util.module_from_spec(spec)
spec.loader.exec_module(nightly)
SOURCE, MAIN = "a" * 40, "b" * 40
VERSION = "2.1.2"
RELEASE = dict(tag_name="v" + VERSION, draft=False, prerelease=False, published_at="2026-12-22")
RUN = dict(id=45, run_attempt=1, head_branch="main", head_sha=MAIN, event="workflow_dispatch",
           status="completed", conclusion="success", path=".github/workflows/" + nightly.CANDIDATE,
           head_repository=dict(full_name=nightly.REPO), repository=dict(full_name=nightly.REPO),
           display_title=f"Blazor v{VERSION} @ {SOURCE}", actor=dict(login="github-actions[bot]"))


class Nightly(unittest.TestCase):
    def setUp(self):
        env = dict(GITHUB_REPOSITORY=nightly.REPO, GITHUB_REF="refs/heads/main",
                   GITHUB_EVENT_NAME="workflow_dispatch", GITHUB_SHA=MAIN)
        self.use(patch.dict(os.environ, env))
        self.gh = self.use(patch.object(nightly, "api"))
        self.http = self.use(patch.object(nightly, "public"))
        self.call = self.use(patch.object(nightly.subprocess, "run"))
        self.feeds = self.use(patch.object(nightly, "indexes", return_value=[set(), set()]))

    def use(self, mock):
        self.addCleanup(mock.stop)
        return mock.start()

    def test_only_stable_unpublished_versions_in_scope(self):
        self.gh.return_value = [RELEASE, dict(RELEASE, tag_name="v2.1.1"),
                                dict(RELEASE, tag_name="v2.0.0"), dict(RELEASE, draft=True),
                                dict(RELEASE, prerelease=True), dict(RELEASE, tag_name="v2.2.0-beta.1")]
        self.feeds.return_value = [{"2.1.1"}, {"2.1.1"}]
        with patch.object(nightly, "start") as start:
            nightly.main([])
            start.assert_called_once_with(VERSION, True)
        self.call.assert_not_called()

    def test_duplicate_partial_and_unknown_feeds(self):
        for feeds in [[{VERSION}, {VERSION}], [set(), {VERSION}], [{VERSION}, set()]]:
            self.feeds.return_value = feeds
            with self.assertRaises(ValueError):
                nightly.main(["require-unpublished", VERSION])
        self.feeds.side_effect = OSError("offline")
        with self.assertRaises(OSError):
            nightly.schedule(False)
        self.call.assert_not_called()

    def test_tag_and_main_ancestry(self):
        ref = dict(object=dict(type="commit", sha=SOURCE))
        self.http.return_value = dict(name="@awc-ui/core", version=VERSION)
        self.gh.side_effect = [RELEASE, ref, dict(merge_base_commit=dict(sha=SOURCE))]
        nightly.verify_source(VERSION, SOURCE)
        for replies in [[dict(RELEASE, draft=True)], [RELEASE, dict(object=dict(type="commit", sha=MAIN))],
                        [RELEASE, ref, dict(merge_base_commit=dict(sha=MAIN))]]:
            self.gh.side_effect = replies
            with self.assertRaises(ValueError):
                nightly.verify_source(VERSION, SOURCE)
        self.call.assert_not_called()

    @patch.object(nightly, "verify_source")
    def test_start_or_reuse_exact_main_candidate(self, verify):
        ref = dict(object=dict(sha=SOURCE))
        self.gh.side_effect = [ref, dict(workflow_runs=[])]
        nightly.start(VERSION, True)
        self.call.assert_not_called()
        self.gh.side_effect = [ref, dict(workflow_runs=[])]
        nightly.start(VERSION, False)
        command = self.call.call_args.args[0]
        self.assertIn(nightly.CANDIDATE, command)
        self.assertIn("source_sha=" + SOURCE, command)
        self.assertNotIn("publish=true", command)
        self.gh.side_effect = [ref, dict(workflow_runs=[dict(RUN, head_sha=SOURCE)]),
                               dict(artifacts=[dict(name="blazor-official-release-45-1", expired=False)])]
        nightly.start(VERSION, False)
        self.assertIn(nightly.PROMOTION, self.call.call_args.args[0])

    @patch.object(nightly, "verify_source")
    def test_only_trusted_success_promotes(self, verify):
        for change in [dict(conclusion="failure"), dict(head_branch="other"), dict(event="pull_request"),
                       dict(display_title="Manual"), dict(actor=dict(login="someone")),
                       dict(head_repository=dict(full_name="a/fork")), dict(path="other")]:
            self.gh.return_value = dict(RUN, **change)
            with self.assertRaises(ValueError):
                nightly.completed(45)
        self.call.assert_not_called()
        self.gh.return_value = RUN
        nightly.completed(45)
        command = self.call.call_args.args[0]
        for field in [nightly.PROMOTION, "candidate_run_id=45", "candidate_sha=" + MAIN,
                      "source_sha=" + SOURCE, "version=" + VERSION, "publish=true"]:
            self.assertIn(field, command)
        verify.assert_called_with(VERSION, SOURCE)

    def test_other_branches_and_forks_cannot_dispatch(self):
        for env in [dict(GITHUB_REF="refs/heads/other"), dict(GITHUB_REPOSITORY="a/fork")]:
            with patch.dict(os.environ, env), self.assertRaises(ValueError):
                nightly.main([])
        self.call.assert_not_called()


if __name__ == "__main__":
    unittest.main()
