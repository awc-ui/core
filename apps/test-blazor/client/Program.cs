using Awc.Blazor.Prototype.Client.Identity;
using Microsoft.AspNetCore.Components.WebAssembly.Hosting;

var builder = WebAssemblyHostBuilder.CreateDefault(args);
builder.Services.AddAwcBlazor(options => options.IdentityRestoreCeiling = TimeSpan.FromSeconds(5));
var identityLogs = new IdentityLogProvider();
builder.Services.AddSingleton(identityLogs);
builder.Logging.AddProvider(identityLogs);
builder.Logging.AddFilter("Awc.Blazor", Microsoft.Extensions.Logging.LogLevel.Debug);
await builder.Build().RunAsync();
