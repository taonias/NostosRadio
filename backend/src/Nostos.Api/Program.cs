using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Nostos.Api.Auth;
using Nostos.Api.Background;
using Nostos.Api.Chat;
using Nostos.Api.Data;
using Nostos.Api.Endpoints;
using Nostos.Api.Integrations;
using Nostos.Api.Options;
using Nostos.Api.Services;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;
var services = builder.Services;

// Configuration (every integration can be changed in appsettings / environment variables)
services.AddOptions<StationOptions>().Bind(config.GetSection(StationOptions.Section));
services.AddOptions<FeatureOptions>().Bind(config.GetSection(FeatureOptions.Section));
services.AddOptions<AppOptions>().Bind(config.GetSection(AppOptions.Section));
services.AddOptions<ChatOptions>().Bind(config.GetSection(ChatOptions.Section));
services.AddOptions<SeedOptions>().Bind(config.GetSection(SeedOptions.Section));
services.AddOptions<CorsOptions>().Bind(config.GetSection(CorsOptions.Section));
services.AddOptions<StreamOptions>().Bind(config.GetSection(StreamOptions.Section));
services.AddOptions<SoundCloudOptions>().Bind(config.GetSection(SoundCloudOptions.Section));
services.AddOptions<WordPressOptions>().Bind(config.GetSection(WordPressOptions.Section));
services.AddOptions<ExpoPushOptions>().Bind(config.GetSection(ExpoPushOptions.Section));
services.AddOptions<SmtpOptions>().Bind(config.GetSection(SmtpOptions.Section));
services.AddOptions<AuthOptions>()
    .Bind(config.GetSection(AuthOptions.Section))
    .Validate(o => o.Jwt.SigningKey.Length >= 32, "Auth:Jwt:SigningKey must be set to a secret of at least 32 characters.")
    .ValidateOnStart();

services.AddSingleton(TimeProvider.System);
services.AddDbContext<NostosDbContext>(o =>
    o.UseNpgsql(config.GetConnectionString("Postgres"), npgsql => npgsql.EnableRetryOnFailure(3)));

// Authentication & authorization
services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IOptionsMonitor<AuthOptions>>((o, auth) =>
    {
        var jwt = auth.CurrentValue.Jwt;
        o.MapInboundClaims = false;
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidIssuer = jwt.Issuer,
            ValidAudience = jwt.Audience,
            IssuerSigningKey = TokenService.SigningKey(jwt),
            NameClaimType = "name",
            RoleClaimType = "role",
            ClockSkew = TimeSpan.FromMinutes(1),
        };
        o.Events = new JwtBearerEvents
        {
            OnMessageReceived = ctx =>
            {
                var token = ctx.Request.Query["access_token"];
                if (!string.IsNullOrEmpty(token) && ctx.HttpContext.Request.Path.StartsWithSegments(ChatHub.Path)) ctx.Token = token;
                return Task.CompletedTask;
            },
        };
    });
services.AddAuthorizationBuilder()
    .AddPolicy(AdminEndpoints.AdminPolicy, p => p.RequireRole("Admin"))
    .AddPolicy(AdminEndpoints.ModeratorPolicy, p => p.RequireRole("Admin", "Moderator"));

services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    var authPerMinute = config.GetValue("RateLimits:AuthPerMinute", 10);
    var requestsPerMinute = config.GetValue("RateLimits:RequestsPerMinute", 300);
    o.AddPolicy(AuthEndpoints.RateLimitPolicy, ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = authPerMinute, Window = TimeSpan.FromMinutes(1) }));
    o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.User.UserId()?.ToString() ?? ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = requestsPerMinute, Window = TimeSpan.FromMinutes(1) }));
});

// JSON: camelCase enums, tolerate EF navigation cycles in admin responses
services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase));
    o.SerializerOptions.ReferenceHandler = ReferenceHandler.IgnoreCycles;
});
services.AddSignalR().AddJsonProtocol(o =>
    o.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase)));

// Integrations
services.AddHttpClient<IcecastClient>(c => c.Timeout = TimeSpan.FromSeconds(10));
services.AddHttpClient<SoundCloudClient>(c => c.Timeout = TimeSpan.FromSeconds(20));
services.AddHttpClient<ExpoPushClient>(c => c.Timeout = TimeSpan.FromSeconds(30));
services.AddHttpClient<WordPressClient>(c =>
{
    c.Timeout = TimeSpan.FromSeconds(30);
    c.DefaultRequestHeaders.UserAgent.ParseAdd("NostosRadioApp/1.0 (+https://nostosradio.gr)");
});
services.AddSingleton<IEmailSender, SmtpEmailSender>();
services.AddSingleton<IAppleIdentityValidator, AppleIdentityValidator>();
services.AddSingleton<IGoogleIdentityValidator, GoogleIdentityValidator>();

// Application services
services.AddSingleton<NowPlayingState>();
services.AddSingleton<SyncSignal>();
services.AddSingleton<ModerationService>();
services.AddScoped<ScheduleService>();
services.AddScoped<TokenService>();
services.AddScoped<EmailCodeService>();
services.AddScoped<UserAccounts>();
services.AddScoped<PushNotificationService>();
services.AddScoped<EpisodeStreamResolver>();
services.AddScoped<WordPressImporter>();
services.AddScoped<Seeder>();

if (config.GetValue("BackgroundJobs:Enabled", true))
{
    services.AddHostedService<StreamMetadataWorker>();
    services.AddHostedService<WordPressSyncWorker>();
    services.AddHostedService<SoundCloudSyncWorker>();
    services.AddHostedService<NotificationWorker>();
}

services.AddProblemDetails();
services.AddOpenApi();
services.AddHealthChecks().AddDbContextCheck<NostosDbContext>("database", tags: ["ready"]);

var corsOrigins = config.GetSection(CorsOptions.Section).Get<CorsOptions>()?.AllowedOrigins ?? [];
if (corsOrigins.Count > 0)
    services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins([.. corsOrigins]).AllowAnyHeader().AllowAnyMethod().AllowCredentials()));

services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownIPNetworks.Clear();
    o.KnownProxies.Clear();
});

var app = builder.Build();

app.UseForwardedHeaders();
app.UseExceptionHandler(new ExceptionHandlerOptions
{
    StatusCodeSelector = ex => ex switch
    {
        BadHttpRequestException bad => bad.StatusCode,
        UnauthorizedAccessException => StatusCodes.Status401Unauthorized,
        _ => StatusCodes.Status500InternalServerError,
    },
});
app.UseStatusCodePages();
if (corsOrigins.Count > 0) app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

if (config.GetValue("Api:EnableDocs", app.Environment.IsDevelopment()))
{
    app.MapOpenApi();
    app.MapScalarApiReference(o => o.WithTitle("Nostos Radio API"));
}

app.MapGet("/", (IOptionsSnapshot<StationOptions> station) => new { name = $"{station.Value.Name} API", status = "ok" }).ExcludeFromDescription();
app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false });
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = c => c.Tags.Contains("ready") });

app.MapPublicEndpoints();
app.MapAuthEndpoints();
app.MapMeEndpoints();
app.MapAdminEndpoints();
app.MapHub<ChatHub>(ChatHub.Path);

await using (var scope = app.Services.CreateAsyncScope())
{
    var db = scope.ServiceProvider.GetRequiredService<NostosDbContext>();
    if (config.GetValue("Database:MigrateOnStartup", true)) await db.Database.MigrateAsync();
    await scope.ServiceProvider.GetRequiredService<Seeder>().SeedAsync(CancellationToken.None);
}

app.Run();

public partial class Program;
