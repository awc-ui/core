#!/usr/bin/env bash
set -euo pipefail
repo=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
destination=${1:?Usage: stage-host.sh <new scratch directory>}
mkdir -p "$destination/wwwroot/benchmarks"
cp "$repo"/packages/blazor/benchmarks/host/{BenchmarkHost.csproj,BenchmarkApp.razor,_Imports.razor,Program.cs} "$destination/"
cp "$repo"/packages/blazor/benchmarks/host/bench.css "$destination/wwwroot/benchmarks/"
cp "$repo"/apps/test-blazor/client/Benchmarks/FormBenchmark.razor "$destination/"
cp "$repo"/apps/test-blazor/server/Components/Benchmarks/FormBenchmarkPage.razor "$destination/"
cp "$repo"/apps/test-blazor/server/wwwroot/benchmarks/core-baseline.mjs "$destination/wwwroot/benchmarks/"
printf 'Build with: dotnet publish %q -c Release -p:AwcRepo=%q -o %q\n' "$destination/BenchmarkHost.csproj" "$repo" "$destination/publish"
