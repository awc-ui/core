"""CLI/template/restore-contract tests only; these do not run a candidate package."""

import contextlib
import importlib.util
import io
import json
from pathlib import Path
import re
import tempfile
import unittest
import xml.etree.ElementTree as ET
import zipfile

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("catalog_runner", HERE / "run-catalog.py")
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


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
                          id="Awc.Blazor", version=dependency)
        with zipfile.ZipFile(path, "w") as archive:
            archive.writestr(path.stem + ".nuspec", ET.tostring(package))

    def test_package_pair_and_private_source_mapping(self):
        version = "1.1.0-rc.2"
        with tempfile.TemporaryDirectory() as scratch:
            root = Path(scratch)
            base, ssr = root / "Awc.Blazor.nupkg", root / "Awc.Blazor.Ssr.nupkg"
            self.package(base, "Awc.Blazor", version)
            self.package(ssr, "Awc.Blazor.Ssr", version, f"[{version}]")
            staged = root / "staged"
            staged.mkdir()
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(runner.stage_catalog_packages(base, ssr, staged, "dependencies"), version)
            self.assertEqual((staged / "feed" / ssr.name).read_bytes(), ssr.read_bytes())
            config = ET.parse(staged / "NuGet.Config")
            patterns = [node.get("pattern") for node in config.findall(".//packageSource[@key='packed-awc']/package")]
            self.assertEqual(patterns, ["Awc.Blazor", "Awc.Blazor.Ssr"])
            cases = [("Awc.Blazor.Ssr", "1.1.0-rc.1", f"[{version}]"),
                     ("Wrong.Provider", version, f"[{version}]"),
                     ("Awc.Blazor.Ssr", version, version),
                     ("Awc.Blazor.Ssr", version, None)]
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
                project.write_text(f'<Project><ItemGroup><PackageReference Include="Awc.Blazor" Version="{version}" /></ItemGroup></Project>')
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
                    self.assertEqual(refs, {"Awc.Blazor": f"[{version}]", "Awc.Blazor.Ssr": f"[{version}]"})
                    self.assertIn('AddAwcBlazorSsr(options => options.NodePath = builder.Configuration["CatalogSsrNodePath"])', program.read_text())
                else:
                    self.assertEqual(refs, {"Awc.Blazor": version})
                    self.assertEqual(program.read_text(), "builder.Services.AddAwcBlazor();")
                runner.require_clean_consumer(app)

    def test_restore_rejects_mismatches_and_source_projects(self):
        version = "1.1.0-rc.2"
        with tempfile.TemporaryDirectory() as scratch:
            app = Path(scratch)
            (app / "obj").mkdir()
            assets = app / "obj/project.assets.json"
            base = {f"Awc.Blazor/{version}": {"type": "package"}}
            pair = {**base, f"Awc.Blazor.Ssr/{version}": {"type": "package"}}
            for prerender, libraries in ((False, base), (True, pair)):
                assets.write_text(json.dumps({"libraries": libraries}))
                runner.verify_catalog_restore(app, version, prerender)
            for libraries in (base, {**base, "Awc.Blazor.Ssr/1.1.0-rc.1": {"type": "package"}},
                              {**pair, "Source/1.0.0": {"type": "project"}}):
                assets.write_text(json.dumps({"libraries": libraries}))
                with self.assertRaises(ValueError):
                    runner.verify_catalog_restore(app, version, True)
            assets.write_text(json.dumps({"libraries": pair}))
            with self.assertRaises(ValueError):
                runner.verify_catalog_restore(app, version, False)

    def test_public_md_compile_inventory_is_retained(self):
        types = set(re.findall(r"typeof\(global::([^\)]+)\)", (HERE / "CatalogCompile.cs.in").read_text()))
        self.assertEqual(len(types), 344)


if __name__ == "__main__":
    unittest.main()
