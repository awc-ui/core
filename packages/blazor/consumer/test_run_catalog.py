"""CLI/template/restore-contract tests only; these do not run a candidate package."""

import contextlib
import importlib.util
import io
import json
from pathlib import Path
import re
import tempfile
import unittest
from unittest.mock import patch
from urllib.parse import urljoin
import xml.etree.ElementTree as ET
import zipfile

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("catalog_runner", HERE / "run-catalog.py")
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)
ssr_spec = importlib.util.spec_from_file_location("ssr_runner", HERE / "run-ssr.py")
ssr_runner = importlib.util.module_from_spec(ssr_spec)
ssr_spec.loader.exec_module(ssr_runner)


class CatalogSetupTests(unittest.TestCase):
    def test_cli_profiles_and_engines(self):
        old = runner.parse_args(["--package", "base.nupkg"])
        self.assertFalse(old.prerender)
        self.assertEqual(old.base_path, "")
        mounted = runner.parse_args(["--package", "base.nupkg", "--base-path", "/customer/ui"])
        self.assertEqual(mounted.base_path, "/customer/ui")
        self.assertEqual(old.browser_engine, ["chromium"])
        ssr = runner.parse_args(["--package", "base.nupkg", "--prerender", "--ssr-package", "ssr.nupkg"])
        self.assertTrue(ssr.prerender)
        self.assertEqual(ssr.browser_engine, ["chromium", "firefox", "webkit"])
        selected = runner.parse_args(["--package", "base.nupkg", "--browser-engine", "webkit",
                                      "--browser-engine", "webkit"])
        self.assertEqual(selected.browser_engine, ["webkit"])
        for options in (["--prerender"], ["--ssr-package", "ssr.nupkg"], ["--node", "/node"],
                        ["--browser-engine", "unknown"], ["--base-path", "//host"],
                        ["--base-path", "/portal/"], ["--base-path", "/bad\"path"]):
            with self.subTest(options=options), contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as error:
                runner.parse_args(["--package", "base.nupkg", *options])
            self.assertEqual(error.exception.code, 2)

    @staticmethod
    def package(path, name, version, dependency=None):
        package = ET.Element("package")
        metadata = ET.SubElement(package, "metadata")
        ET.SubElement(metadata, "id").text = name
        ET.SubElement(metadata, "version").text = version
        if dependency is not None:
            ET.SubElement(ET.SubElement(metadata, "dependencies"), "dependency",
                          id="AWCUI.Blazor", version=dependency)
        with zipfile.ZipFile(path, "w") as archive:
            archive.writestr(path.stem + ".nuspec", ET.tostring(package))

    def test_package_pair_and_private_source_mapping(self):
        version = "1.1.0-rc.2"
        with tempfile.TemporaryDirectory() as scratch:
            root = Path(scratch)
            base, ssr = root / "AWCUI.Blazor.nupkg", root / "AWCUI.Blazor.Ssr.nupkg"
            self.package(base, "AWCUI.Blazor", version)
            self.package(ssr, "AWCUI.Blazor.Ssr", version, f"[{version}]")
            staged = root / "staged"
            staged.mkdir()
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(runner.stage_catalog_packages(base, ssr, staged, "dependencies"), version)
            self.assertEqual((staged / "feed" / ssr.name).read_bytes(), ssr.read_bytes())
            config = ET.parse(staged / "NuGet.Config")
            patterns = [node.get("pattern") for node in config.findall(".//packageSource[@key='packed-awc']/package")]
            self.assertEqual(patterns, ["AWCUI.Blazor", "AWCUI.Blazor.Ssr"])
            cases = [("AWCUI.Blazor.Ssr", "1.1.0-rc.1", f"[{version}]"),
                     ("Wrong.Provider", version, f"[{version}]"),
                     ("AWCUI.Blazor.Ssr", version, version),
                     ("AWCUI.Blazor.Ssr", version, None)]
            for index, (name, other_version, dependency) in enumerate(cases):
                with self.subTest(case=index):
                    self.package(ssr, name, other_version, dependency)
                    target = root / str(index)
                    target.mkdir()
                    with contextlib.redirect_stdout(io.StringIO()), self.assertRaises(ValueError):
                        runner.stage_catalog_packages(base, ssr, target, "dependencies")

    def test_render_modes_and_exact_package_references(self):
        version = "1.1.0-rc.2"
        for prerender in (False, True):
            with self.subTest(prerender=prerender), tempfile.TemporaryDirectory() as scratch:
                app = Path(scratch)
                (app / "Components/Pages").mkdir(parents=True)
                project = app / "App.csproj"
                project.write_text(f'<Project><ItemGroup><PackageReference Include="AWCUI.Blazor" Version="{version}" /></ItemGroup></Project>')
                program = app / "Program.cs"
                program.write_text("builder.Services.AddAwcBlazor();")
                runner.configure_catalog(app, project, version, prerender)
                page = (app / "Components/Pages/PackedCatalog.razor").read_text()
                self.assertIn(f"InteractiveServerRenderMode(prerender: {str(prerender).lower()})", page)
                self.assertNotIn("__CATALOG_PRERENDER__", page)
                self.assertIn('data-interactive="@RendererInfo.IsInteractive.ToString().ToLowerInvariant()"', page)
                self.assertIn('id="catalog-rendered"', page)
                refs = {node.get("Include"): node.get("Version") for node in ET.parse(project).findall(".//PackageReference")}
                if prerender:
                    self.assertEqual(refs, {"AWCUI.Blazor": f"[{version}]", "AWCUI.Blazor.Ssr": f"[{version}]"})
                    self.assertIn('AddAwcBlazorSsr(options => options.NodePath = builder.Configuration["CatalogSsrNodePath"])', program.read_text())
                else:
                    self.assertEqual(refs, {"AWCUI.Blazor": version})
                    self.assertEqual(program.read_text(), "builder.Services.AddAwcBlazor();")
                runner.require_clean_consumer(app)

    def test_ssr_package_keeps_assembly_named_xml_documentation(self):
        version = "1.3.2"
        for documentation in ("Awc.Blazor.Ssr.xml", "AWCUI.Blazor.Ssr.xml"):
            with self.subTest(documentation=documentation), tempfile.TemporaryDirectory() as scratch:
                root = Path(scratch)
                base, ssr = root / "AWCUI.Blazor.nupkg", root / "AWCUI.Blazor.Ssr.nupkg"
                self.package(base, "AWCUI.Blazor", version)
                self.package(ssr, "AWCUI.Blazor.Ssr", version, f"[{version}]")
                with zipfile.ZipFile(ssr, "a") as archive:
                    archive.writestr(f"lib/net10.0/{documentation}", "<doc />")
                staged = root / "staged"
                staged.mkdir()
                with contextlib.redirect_stdout(io.StringIO()):
                    if documentation == "Awc.Blazor.Ssr.xml":
                        self.assertEqual(ssr_runner.stage_packages(base, ssr, staged, "dependencies"), version)
                    else:
                        with self.assertRaisesRegex(ValueError, "API XML documentation"):
                            ssr_runner.stage_packages(base, ssr, staged, "dependencies")

    def test_published_head_uses_stable_asset_base_and_new_initializer(self):
        # HTTP fixtures validate the consumer's URL contract, not browser execution.
        version = "1.3.2"
        for base_path in ("", "/customer/ui"):
            with self.subTest(base_path=base_path):
                origin = "http://consumer.invalid"
                root = origin + base_path + "/"
                asset_base = f"_content/Awc.Blazor/v/{version}/"
                styles = [asset_base + name for name in ("one.css", "two.css", "three.css", "four.css")]
                modules = [asset_base + name for name in ("early.js", "watch.js")]
                initializer = "_content/Awc.Blazor/AWCUI.Blazor.lib.module.js"
                resources = {urljoin(root, name): b"asset" for name in [*styles, *modules, initializer]}
                calls = []

                def open_resource(url, timeout):
                    calls.append(url)
                    if url == urljoin(root, "packed-field"):
                        nonce = str(len(calls))
                        compat = json.dumps({"library": version, "core": version, "protocol": 3})
                        links = "".join(f'<link rel="stylesheet" href="{name}" nonce="{nonce}">' for name in styles)
                        scripts = "".join(f'<script type="module" src="{name}" nonce="{nonce}"></script>' for name in modules)
                        data = (f'<head><base href="{base_path}/"><meta name="awc-compat" content=\'{compat}\'>'
                                f'{links}{scripts}</head><p id="bound-value">Initial</p>').encode()
                    else:
                        data = resources[url]
                    response = io.BytesIO(data)
                    response.status = 200
                    return response

                with patch.object(runner.baseline, "build_opener") as opener, contextlib.redirect_stdout(io.StringIO()):
                    opener.return_value.open.side_effect = open_resource
                    runner.baseline.verify_head(origin, version, base_path)
                self.assertEqual(set(calls), {*resources, urljoin(root, "packed-field")})

    def test_restore_rejects_mismatches_and_source_projects(self):
        version = "1.1.0-rc.2"
        with tempfile.TemporaryDirectory() as scratch:
            app = Path(scratch)
            (app / "obj").mkdir()
            assets = app / "obj/project.assets.json"
            base = {f"AWCUI.Blazor/{version}": {"type": "package"}}
            pair = {**base, f"AWCUI.Blazor.Ssr/{version}": {"type": "package"}}
            for prerender, libraries in ((False, base), (True, pair)):
                assets.write_text(json.dumps({"libraries": libraries}))
                runner.verify_catalog_restore(app, version, prerender)
            for libraries in (base, {**base, "AWCUI.Blazor.Ssr/1.1.0-rc.1": {"type": "package"}},
                              {**pair, "Source/1.0.0": {"type": "project"}}):
                assets.write_text(json.dumps({"libraries": libraries}))
                with self.assertRaises(ValueError):
                    runner.verify_catalog_restore(app, version, True)
            assets.write_text(json.dumps({"libraries": pair}))
            with self.assertRaises(ValueError):
                runner.verify_catalog_restore(app, version, False)
            assets.write_text(json.dumps({"libraries": {**base, f"awcui.blazor.ssr/{version}": {"type": "package"}}}))
            with self.assertRaisesRegex(ValueError, "optional SSR provider"):
                runner.baseline.verify_resolved_packages(app, "Server", version)

    def test_restore_rejects_mixed_package_identities(self):
        version = "1.3.2"
        legacy_ids = ("Awc.Blazor", "Awc.Blazor.Ssr")
        lookalikes = ("Awc.Blazor.Tools", "Awc.Blazor.Ssr.Tools", "AWCUI.Blazor.Ssr.Tools",
                     "Awc.BlazorX", "Awc.Blazor.SsrX", "AWCUI.Blazor.SsrX")
        for prerender in (False, True):
            with self.subTest(prerender=prerender), tempfile.TemporaryDirectory() as scratch:
                app = Path(scratch)
                (app / "obj").mkdir()
                assets = app / "obj/project.assets.json"
                libraries = {f"AWCUI.Blazor/{version}": {"type": "package"}}
                if prerender:
                    libraries[f"AWCUI.Blazor.Ssr/{version}"] = {"type": "package"}
                for injected in ((legacy_ids[0],), (legacy_ids[1],), legacy_ids,
                                 tuple(name.swapcase() for name in legacy_ids)):
                    with self.subTest(injected=injected):
                        mixed = {**libraries, **{f"{name}/1.1.0-rc.2": {"type": "package"} for name in injected}}
                        assets.write_text(json.dumps({"libraries": mixed}))
                        if not prerender:
                            with self.assertRaises(ValueError):
                                runner.baseline.verify_resolved_packages(app, "Server", version)
                        with self.assertRaises(ValueError):
                            runner.verify_catalog_restore(app, version, prerender)
                unrelated = {**libraries, **{f"{name}/1.0.0": {"type": "package"} for name in lookalikes}}
                assets.write_text(json.dumps({"libraries": unrelated}))
                if not prerender:
                    runner.baseline.verify_resolved_packages(app, "Server", version)
                runner.verify_catalog_restore(app, version, prerender)

    def test_public_md_compile_inventory_is_retained(self):
        types = set(re.findall(r"typeof\(global::([^\)]+)\)", (HERE / "CatalogCompile.cs.in").read_text()))
        self.assertEqual(len(types), 344)


if __name__ == "__main__":
    unittest.main()
