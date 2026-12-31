"""Synthetic archives and REST responses only: no network, SDK, package build or push."""

import copy
import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from types import SimpleNamespace

SCRIPT = Path(__file__).resolve().parents[1] / "official-release.py"
spec = importlib.util.spec_from_file_location("official_release", SCRIPT)
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)
SHA = "a" * 40
REPO = "awc-ui/core"
# Fixed consumer contract: independent of the validator under test.
ASSEMBLIES = {"AWCUI.Blazor": "Awc.Blazor", "AWCUI.Blazor.Ssr": "Awc.Blazor.Ssr"}


class OfficialRelease(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="awc-official-release-fixture-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.packages = self.root / "packages"
        self.packages.mkdir()
        self.bundle = self.root / "bundle"
        self.version = "1.1.0"
        self.run = {"id": 123, "run_attempt": 2, "workflow_id": 456, "path": release.WORKFLOW_PATH,
                    "name": release.WORKFLOW_NAME, "event": "workflow_dispatch", "head_branch": "main",
                    "head_sha": SHA, "status": "completed", "conclusion": "success", "pull_requests": [],
                    "repository": {"id": 42, "full_name": REPO}, "head_repository": {"id": 42, "full_name": REPO}}
        self.workflow = {"id": 456, "path": release.WORKFLOW_PATH, "name": release.WORKFLOW_NAME, "state": "active"}
        self.artifact = {"id": 789, "name": "blazor-official-release-123-2", "expired": False,
                         "digest": "sha256:" + "b" * 64,
                         "workflow_run": {"id": 123, "repository_id": 42, "head_repository_id": 42,
                                          "head_branch": "main", "head_sha": SHA}}
        self.args = SimpleNamespace(repository=REPO, repository_id=42, run_id=123, sha=SHA, source_sha=None,
                                    version=self.version, packages=self.packages, output=self.bundle,
                                    bundle=self.bundle, artifact_zip=self.root / "artifact.zip", run_attempt=2, run_json=self.root / "run.json",
                                    workflow_json=self.root / "workflow.json", artifacts_json=self.root / "artifacts.json")
        self.write_provenance()
        self.make_packages()

    def write_provenance(self):
        for path, data in [(self.args.run_json, self.run), (self.args.workflow_json, self.workflow),
                           (self.args.artifacts_json, [{"artifacts": [self.artifact]}])]:
            path.write_text(json.dumps(data))

    def stage_bundle(self):
        manifest = release.stage(self.args)
        self.zip_bundle()
        self.artifact["digest"] = "sha256:" + release.sha256(self.args.artifact_zip)
        self.write_provenance()
        return manifest

    def zip_bundle(self):
        with zipfile.ZipFile(self.args.artifact_zip, "w") as archive:
            for path in sorted(self.bundle.iterdir()):
                archive.write(path, path.name)

    def make_packages(self):
        for package, assembly in ASSEMBLIES.items():
            for extension in ("nupkg", "snupkg"):
                symbols = '<packageTypes><packageType name="SymbolsPackage"/></packageTypes>' if extension == "snupkg" else ""
                dep = f'<dependencies><group targetFramework="net10.0"><dependency id="AWCUI.Blazor" version="[{self.version}]"/></group></dependencies>' if package.endswith("Ssr") else ""
                xml = f'<package xmlns="http://schemas.microsoft.com/packaging/2013/05/nuspec.xsd"><metadata><id>{package}</id><version>{self.version}</version><repository type="git" url="https://github.com/{REPO}" commit="{SHA}"/>{dep}{symbols}</metadata></package>'
                path = self.packages / f"{package}.{self.version}.{extension}"
                with zipfile.ZipFile(path, "w") as archive:
                    archive.writestr(package + ".nuspec", xml)
                    archive.writestr(f"lib/net10.0/{assembly}." + ("pdb" if extension == "snupkg" else "dll"), b"SYNTHETIC FIXTURE, NOT AN ASSEMBLY")
        self.rehash(self.packages)

    def rehash(self, directory):
        hashes = {name: release.sha256(directory / name) for name in release.names(self.version)}
        (directory / "SHA256SUMS").write_text("".join(f"{digest}  ./{name}\n" for name, digest in hashes.items()))
        return hashes

    def rewrite_archive(self, name, mutate):
        path = self.packages / name
        with zipfile.ZipFile(path) as archive:
            entries = {item: archive.read(item) for item in archive.namelist()}
        mutate(entries)
        with zipfile.ZipFile(path, "w") as archive:
            for key, value in entries.items():
                archive.writestr(key, value)
        self.rehash(self.packages)

    def assert_rejected(self, call, message):
        with self.assertRaisesRegex(ValueError, message):
            call()

    def test_stable_and_prerelease_versions(self):
        for value in ["1.1.0", "0.0.0", "1.1.0-rc.2", "2.0.0-preview-next.12"]:
            self.assertEqual(release.version(value), value)
        for value in ["01.1.0", "1.01.0", "1.0", "v1.1.0", "1.1.0.0", "1.1.0+build", "1.1.0-01", "1.1.0-rc.02", "1.1.0\n", "../1.0.0", "$(id)", "1.0.0-" + "x" * 128]:
            with self.subTest(value=value):
                self.assert_rejected(lambda: release.version(value), "version|identifiers")

    def test_stage_and_validate_exact_bytes_without_modifying_inputs(self):
        before = {p.name: p.read_bytes() for p in self.packages.iterdir()}
        self.stage_bundle()
        result = release.validate(self.args)
        self.assertEqual(result["status"], "validated-only")
        self.assertEqual(result["artifact_id"], 789)
        for name, contents in before.items():
            self.assertEqual((self.packages / name).read_bytes(), contents)
            self.assertEqual((self.bundle / name).read_bytes(), contents)
        with self.assertRaises(FileExistsError):
            self.stage_bundle()

    def test_pinned_source_is_independent_of_authenticated_dispatch(self):
        manifest = self.stage_bundle()
        self.assertEqual(manifest["head_sha"], SHA)
        self.args.source_sha = SHA
        self.assertEqual(release.validate(self.args)["source_sha"], SHA)
        # A later main dispatch builds the same verified release tag.
        dispatch = "d" * 40
        self.args.sha = dispatch
        self.run["head_sha"] = dispatch
        self.artifact["workflow_run"]["head_sha"] = dispatch
        self.write_provenance()
        self.args.bundle = self.root / "downloaded"
        release.unpack(self.args)
        result = release.validate(self.args)
        self.assertEqual((result["head_sha"], result["source_sha"]), (dispatch, SHA))
        for invalid in [None, dispatch, "e" * 40, "", "main"]:
            self.args.source_sha = invalid
            self.assert_rejected(lambda: release.validate(self.args), "commit")
        self.args.source_sha = SHA
        self.args.sha = SHA
        self.assert_rejected(lambda: release.validate(self.args), "candidate SHA")
        self.args.sha = dispatch
        self.artifact["workflow_run"]["head_sha"] = SHA
        self.write_provenance()
        self.assert_rejected(lambda: release.validate(self.args), "artifact")

    def test_new_package_ids_keep_the_original_assembly_and_symbol_names(self):
        self.assertEqual(release.names("1.3.2"), [
            "AWCUI.Blazor.1.3.2.nupkg", "AWCUI.Blazor.Ssr.1.3.2.nupkg",
            "AWCUI.Blazor.1.3.2.snupkg", "AWCUI.Blazor.Ssr.1.3.2.snupkg",
        ])
        for package, assembly in ASSEMBLIES.items():
            for extension, binary in [("nupkg", "dll"), ("snupkg", "pdb")]:
                with zipfile.ZipFile(self.packages / f"{package}.{self.version}.{extension}") as archive:
                    self.assertIn(f"{package}.nuspec", archive.namelist())
                    self.assertIn(f"lib/net10.0/{assembly}.{binary}", archive.namelist())
                    self.assertNotIn(f"lib/net10.0/{package}.{binary}", archive.namelist())
        self.stage_bundle()
        self.assertEqual(release.validate(self.args)["status"], "validated-only")

    def test_rejects_renamed_foreign_or_extra_assembly_and_symbol_files(self):
        for package, assembly in ASSEMBLIES.items():
            for extension, binary in [("nupkg", "dll"), ("snupkg", "pdb")]:
                for replacement in [package, "Other"]:
                    for retain_original in [False, True]:
                        with self.subTest(package=package, binary=binary, replacement=replacement, extra=retain_original):
                            self.make_packages()
                            def mutate(entries):
                                original = f"lib/net10.0/{assembly}.{binary}"
                                entries[f"lib/net10.0/{replacement}.{binary}"] = entries[original]
                                if not retain_original:
                                    del entries[original]
                            self.rewrite_archive(f"{package}.{self.version}.{extension}", mutate)
                            self.assert_rejected(lambda: self.stage_bundle(), "assembly")

    def test_rejects_legacy_package_ids_in_manifests_and_archive_names(self):
        for package, legacy in ASSEMBLIES.items():
            for extension in ["nupkg", "snupkg"]:
                with self.subTest(package=package, extension=extension):
                    name = f"{package}.{self.version}.{extension}"
                    self.make_packages()
                    def old_id(entries):
                        key = f"{package}.nuspec"
                        entries[key] = entries[key].replace(f"<id>{package}</id>".encode(), f"<id>{legacy}</id>".encode())
                    self.rewrite_archive(name, old_id)
                    self.assert_rejected(lambda: self.stage_bundle(), "id mismatch")
                    self.make_packages()
                    self.rewrite_archive(name, lambda entries: entries.update({f"{legacy}.nuspec": entries.pop(f"{package}.nuspec")}))
                    self.assert_rejected(lambda: self.stage_bundle(), "nuspec identity")
                    self.make_packages()
                    old_path = self.packages / f"{legacy}.{self.version}.{extension}"
                    (self.packages / name).rename(old_path)
                    self.assert_rejected(lambda: self.stage_bundle(), "four archives")
                    old_path.unlink()

    def test_rejects_base_package_dependencies_on_either_wrapper_identity(self):
        for dependency in ["Awc.Blazor", "Awc.Blazor.Ssr", "Awc.Blazor.Testing", "AWCUI.Blazor", "AWCUI.Blazor.Ssr", "AWCUI.Blazor.Testing"]:
            self.make_packages()
            def mutate(entries):
                key = "AWCUI.Blazor.nuspec"
                entries[key] = entries[key].replace(b"</metadata>", f'<dependencies><dependency id="{dependency}" version="1.1.0"/></dependencies></metadata>'.encode())
            self.rewrite_archive(f"AWCUI.Blazor.{self.version}.nupkg", mutate)
            self.assert_rejected(lambda: self.stage_bundle(), "must not depend on SSR/testing")

    def test_prerelease_archives_remain_supported(self):
        for p in self.packages.iterdir():
            p.unlink()
        self.version = self.args.version = "1.1.0-rc.3"
        self.make_packages()
        self.stage_bundle()
        self.assertEqual(release.validate(self.args)["version"], self.version)

    def test_rejects_wrong_run_provenance(self):
        changes = {"workflow_id": 999, "path": ".github/workflows/ci.yml", "name": "lookalike",
                   "id": 124, "event": "pull_request", "head_branch": "feature", "head_sha": "c" * 40,
                   "status": "in_progress", "conclusion": "failure", "run_attempt": 0,
                   "pull_requests": [{"number": 1}], "repository": {"id": 42, "full_name": "other/core"},
                   "head_repository": {"id": 43, "full_name": REPO}}
        for field, value in changes.items():
            with self.subTest(field=field):
                run = copy.deepcopy(self.run)
                run[field] = value
                self.assert_rejected(lambda: release.check_run(run, self.workflow, [{"artifacts": [self.artifact]}], REPO, 42, 123, SHA), ".+")

    def test_accepts_the_run_name_of_a_pinned_candidate_only(self):
        check = lambda name: release.check_run({**self.run, "name": name}, self.workflow, [{"artifacts": [self.artifact]}], REPO, 42, 123, SHA)
        check(f"Blazor v2.1.2 @ {SHA}")
        for name in (f"Blazor v2.1.2 @ {SHA}x", "Blazor v2.1.2", f"Other v2.1.2 @ {SHA}", None):
            with self.subTest(name=name):
                self.assert_rejected(lambda: check(name), "wrong run workflow")

    def test_rejects_lookalike_or_disabled_workflow(self):
        for field, value in [("id", 999), ("path", ".github/workflows/publish.yml"), ("name", "Other"), ("state", "disabled_manually")]:
            workflow = {**self.workflow, field: value}
            self.assert_rejected(lambda: release.check_run(self.run, workflow, [{"artifacts": [self.artifact]}], REPO, 42, 123, SHA), "workflow")

    def test_rejects_expired_duplicate_stale_and_unbound_artifacts(self):
        variants = [[], [self.artifact, self.artifact], [{**self.artifact, "expired": True}],
                    [{**self.artifact, "name": "blazor-official-release-123-1"}], [{**self.artifact, "digest": ""}]]
        for field, value in [("id", 124), ("head_sha", "c" * 40), ("repository_id", 43), ("head_repository_id", 43), ("head_branch", "feature")]:
            variants.append([{**self.artifact, "workflow_run": {**self.artifact["workflow_run"], field: value}}])
        for artifacts in variants:
            self.assert_rejected(lambda: release.check_run(self.run, self.workflow, [{"artifacts": artifacts}], REPO, 42, 123, SHA), "artifact")

    def test_rejects_wrong_expected_version(self):
        self.stage_bundle()
        self.args.version = "1.2.0"
        self.assert_rejected(lambda: release.validate(self.args), "bundle")

    def test_rejects_hash_changes_before_metadata_is_trusted(self):
        self.stage_bundle()
        path = self.bundle / release.names(self.version)[0]
        path.write_bytes(path.read_bytes() + b"tampering")
        self.assert_rejected(lambda: release.validate(self.args), "SHA256 mismatch")

    def test_authenticated_zip_unpack_and_read_only_validation(self):
        self.stage_bundle()
        expected = {p.name: p.read_bytes() for p in self.bundle.iterdir()}
        self.args.bundle = self.root / "downloaded"
        self.assertEqual(release.unpack(self.args)["status"], "authenticated-zip-unpacked")
        self.assertEqual(release.validate(self.args)["status"], "validated-only")
        self.assertEqual(expected, {p.name: p.read_bytes() for p in self.args.bundle.iterdir()})

    def test_outer_digest_mismatch_fails_before_extraction(self):
        self.stage_bundle()
        self.args.artifact_zip.write_bytes(self.args.artifact_zip.read_bytes() + b"tampering")
        self.args.bundle = self.root / "must-not-exist"
        self.assert_rejected(lambda: release.unpack(self.args), "artifact ZIP SHA256 mismatch")
        self.assertFalse(self.args.bundle.exists())
        self.assert_rejected(lambda: release.validate(self.args), "artifact ZIP SHA256 mismatch")

    def test_consistent_substitution_cannot_authenticate_itself(self):
        self.stage_bundle()
        original_digest = self.artifact["digest"]
        name = release.names(self.version)[0]
        path = self.bundle / name
        with zipfile.ZipFile(path, "a") as archive:
            archive.writestr("substituted-payload.txt", "coherently substituted archive")
        hashes = self.rehash(self.bundle)
        manifest_path = self.bundle / release.MANIFEST
        manifest = json.loads(manifest_path.read_text())
        manifest["files"] = hashes
        manifest_path.write_text(json.dumps(manifest))
        # All inner hashes and metadata remain consistent: only an external
        # digest binding can reject this replacement, even with its own manifest.
        self.assertEqual(release.check_archives(self.bundle, self.version, REPO, SHA, True), hashes)
        self.assert_rejected(lambda: release.validate(self.args), "bundle differs from authenticated artifact")
        self.zip_bundle()
        self.assertNotEqual("sha256:" + release.sha256(self.args.artifact_zip), original_digest)
        self.assert_rejected(lambda: release.validate(self.args), "artifact ZIP SHA256 mismatch")

    def test_outer_zip_rejects_paths_duplicates_and_symlinks_before_writing(self):
        self.stage_bundle()
        self.args.bundle = self.root / "must-not-exist"
        for variant in ("path", "duplicate", "symlink"):
            with self.subTest(variant=variant):
                self.zip_bundle()
                with zipfile.ZipFile(self.args.artifact_zip, "a") as archive:
                    if variant == "path":
                        archive.writestr("../outside", "bad")
                    elif variant == "duplicate":
                        import warnings
                        with warnings.catch_warnings():
                            warnings.simplefilter("ignore", UserWarning)
                            archive.writestr("SHA256SUMS", "duplicate")
                    else:
                        # Recreate with exactly six entries but replace one with a symlink.
                        pass
                if variant == "symlink":
                    with zipfile.ZipFile(self.args.artifact_zip, "w") as archive:
                        for path in sorted(self.bundle.iterdir()):
                            if path.name == "SHA256SUMS":
                                info = zipfile.ZipInfo(path.name)
                                info.create_system = 3
                                info.external_attr = 0o120777 << 16
                                archive.writestr(info, "../outside")
                            else:
                                archive.write(path, path.name)
                self.artifact["digest"] = "sha256:" + release.sha256(self.args.artifact_zip)
                self.write_provenance()
                self.assert_rejected(lambda: release.unpack(self.args), "artifact ZIP")
                self.assertFalse(self.args.bundle.exists())

    def test_rejects_manifest_replay_and_file_substitution(self):
        self.stage_bundle()
        path = self.bundle / release.MANIFEST
        original = json.loads(path.read_text())
        for field, value in [("run_attempt", 1), ("run_id", 124), ("head_sha", "c" * 40), ("version", "1.2.0"), ("files", {})]:
            path.write_text(json.dumps({**original, field: value}))
            self.assert_rejected(lambda: release.validate(self.args), "manifest")

    def test_rejects_checksum_path_duplicate_missing_and_wrong_hash(self):
        self.stage_bundle()
        path = self.bundle / "SHA256SUMS"
        original = path.read_text()
        for contents in [original + original.splitlines()[0] + "\n", "", original.replace("./AWCUI.Blazor.", "../AWCUI.Blazor."), original.replace(original[:64], "0" * 64)]:
            path.write_text(contents)
            self.assert_rejected(lambda: release.validate(self.args), "checksum|SHA256")

    def test_rejects_extra_files_directories_and_symlinks(self):
        self.stage_bundle()
        extra = self.bundle / "Awc.Blazor.Testing.1.1.0.nupkg"
        extra.write_text("unexpected")
        self.assert_rejected(lambda: release.validate(self.args), "bundle")
        extra.unlink()
        path = self.bundle / release.names(self.version)[0]
        path.unlink()
        path.symlink_to(self.packages / path.name)
        self.assert_rejected(lambda: release.validate(self.args), "regular files")
        path.unlink()
        path.mkdir()
        self.assert_rejected(lambda: release.validate(self.args), "regular files")

    def test_rejects_nuspec_id_version_commit_and_inexact_ssr_dependency(self):
        name = f"AWCUI.Blazor.Ssr.{self.version}.nupkg"
        for old, new, error in [("<id>AWCUI.Blazor.Ssr</id>", "<id>Awc.Blazor.Testing</id>", "id mismatch"),
                                ("<version>1.1.0</version>", "<version>1.2.0</version>", "version mismatch"),
                                (SHA, "c" * 40, "commit mismatch"), (SHA, "", "commit mismatch"), ("[1.1.0]", "1.1.0", "exactly"),
                                ("[1.1.0]", "[1.1.0,2.0.0)", "exactly"), ("[1.1.0]", "[1.1.0-rc.2]", "exactly"),
                                ('id="AWCUI.Blazor"', 'id="Awc.Blazor"', "exactly")]:
            self.make_packages()
            def mutate(entries):
                key = "AWCUI.Blazor.Ssr.nuspec"
                entries[key] = entries[key].decode().replace(old, new).encode()
            self.rewrite_archive(name, mutate)
            self.assert_rejected(lambda: self.stage_bundle(), error)

    def test_rejects_symbols_identity_and_missing_pdb(self):
        name = f"AWCUI.Blazor.{self.version}.snupkg"
        self.rewrite_archive(name, lambda entries: entries.pop("lib/net10.0/Awc.Blazor.pdb"))
        self.assert_rejected(lambda: self.stage_bundle(), "no PDB")
        self.make_packages()
        def mutate(entries):
            entries["AWCUI.Blazor.nuspec"] = entries["AWCUI.Blazor.nuspec"].replace(b"SymbolsPackage", b"Dependency")
        self.rewrite_archive(name, mutate)
        self.assert_rejected(lambda: self.stage_bundle(), "SymbolsPackage")

    def test_rejects_unsafe_zip_and_xml_entities(self):
        name = release.names(self.version)[0]
        self.rewrite_archive(name, lambda entries: entries.update({"../outside": b"bad"}))
        self.assert_rejected(lambda: self.stage_bundle(), "unsafe ZIP")
        self.make_packages()
        def mutate(entries):
            entries["AWCUI.Blazor.nuspec"] = b'<!DOCTYPE package [<!ENTITY x "bad">]>' + entries["AWCUI.Blazor.nuspec"]
        self.rewrite_archive(name, mutate)
        self.assert_rejected(lambda: self.stage_bundle(), "entities")

    def test_local_cli_validate_is_offline_and_read_only(self):
        self.stage_bundle()
        before = {p.name: p.read_bytes() for p in self.bundle.iterdir()}
        command = [sys.executable, "-B", str(SCRIPT), "validate", "--bundle", str(self.bundle),
                   "--artifact-zip", str(self.args.artifact_zip), "--version", self.version, "--repository", REPO, "--repository-id", "42",
                   "--run-id", "123", "--sha", SHA, "--run-json", str(self.args.run_json),
                   "--workflow-json", str(self.args.workflow_json), "--artifacts-json", str(self.args.artifacts_json)]
        result = subprocess.run(command, capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(result.stdout)["status"], "validated-only")
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.bundle.iterdir()})
        invalid = subprocess.run([*command, "--publish"], capture_output=True, text=True)
        self.assertNotEqual(invalid.returncode, 0)
        self.assertIn("unrecognized arguments", invalid.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
