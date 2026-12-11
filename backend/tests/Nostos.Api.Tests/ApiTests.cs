using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Testcontainers.PostgreSql;

namespace Nostos.Api.Tests;

public sealed class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly PostgreSqlContainer _postgres = new PostgreSqlBuilder().WithImage("postgres:17-alpine").Build();

    public async Task InitializeAsync() => await _postgres.StartAsync();

    async Task IAsyncLifetime.DisposeAsync()
    {
        await _postgres.DisposeAsync();
        await base.DisposeAsync();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Postgres", _postgres.GetConnectionString());
        builder.UseSetting("BackgroundJobs:Enabled", "false");
        builder.UseSetting("Seed:DemoContent", "true");
        builder.UseSetting("RateLimits:AuthPerMinute", "1000");
        builder.UseSetting("Auth:Jwt:SigningKey", "integration-tests-signing-key-0123456789abcdef");
        builder.UseSetting("Auth:EmailCode:ReviewAccounts:0:Email", "admin@test.gr");
        builder.UseSetting("Auth:EmailCode:ReviewAccounts:0:Code", "111111");
        builder.UseSetting("Auth:EmailCode:ReviewAccounts:1:Email", "listener@test.gr");
        builder.UseSetting("Auth:EmailCode:ReviewAccounts:1:Code", "222222");
        builder.UseSetting("Auth:EmailCode:ReviewAccounts:2:Email", "deleteme@test.gr");
        builder.UseSetting("Auth:EmailCode:ReviewAccounts:2:Code", "333333");
        builder.UseSetting("Auth:AdminEmails:0", "admin@test.gr");
    }
}

public sealed class ApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private async Task<HttpClient> SignInAsync(string email, string code)
    {
        var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/email/verify", new { email, code });
        response.EnsureSuccessStatusCode();
        var auth = await response.Content.ReadFromJsonAsync<JsonElement>(Json);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.GetProperty("accessToken").GetString());
        return client;
    }

    [Fact]
    public async Task Config_exposes_stream_and_features()
    {
        var config = await factory.CreateClient().GetFromJsonAsync<JsonElement>("/api/config", Json);

        Assert.Equal("Nostos Radio 100.6", config.GetProperty("station").GetProperty("name").GetString());
        Assert.False(string.IsNullOrEmpty(config.GetProperty("stream").GetProperty("liveUrl").GetString()));
        Assert.True(config.GetProperty("auth").GetProperty("email").GetBoolean());
    }

    [Fact]
    public async Task Schedule_returns_a_continuous_week()
    {
        var days = await factory.CreateClient().GetFromJsonAsync<JsonElement>("/api/schedule?days=7", Json);

        Assert.Equal(7, days.GetArrayLength());
        foreach (var day in days.EnumerateArray())
        {
            var items = day.GetProperty("items").EnumerateArray().ToList();
            Assert.NotEmpty(items);
            for (var i = 1; i < items.Count; i++)
                Assert.Equal(items[i - 1].GetProperty("endsAt").GetDateTimeOffset(), items[i].GetProperty("startsAt").GetDateTimeOffset());
        }
    }

    [Fact]
    public async Task Live_always_has_a_show_on_air()
    {
        var live = await factory.CreateClient().GetFromJsonAsync<JsonElement>("/api/live", Json);

        Assert.Equal(JsonValueKind.Object, live.GetProperty("show").ValueKind);
        Assert.True(live.GetProperty("show").GetProperty("isLive").GetBoolean());
    }

    [Theory]
    [InlineData("galani")]
    [InlineData("γαλανη")]
    [InlineData("ΓΑΛΆΝΗ")]
    public async Task Search_matches_greek_and_latin_spellings(string query)
    {
        var result = await factory.CreateClient().GetFromJsonAsync<JsonElement>($"/api/search?q={Uri.EscapeDataString(query)}", Json);

        Assert.Contains(result.GetProperty("shows").EnumerateArray(), s => s.GetProperty("slug").GetString() == "foteini-galani");
    }

    [Fact]
    public async Task Episode_stream_resolves_direct_audio()
    {
        var client = factory.CreateClient();
        var episodes = await client.GetFromJsonAsync<JsonElement>("/api/episodes?pageSize=1", Json);
        var id = episodes.GetProperty("items")[0].GetProperty("id").GetString();

        var stream = await client.GetFromJsonAsync<JsonElement>($"/api/episodes/{id}/stream", Json);

        Assert.StartsWith("https://", stream.GetProperty("url").GetString());
    }

    [Fact]
    public async Task Wrong_email_code_is_rejected()
    {
        var response = await factory.CreateClient().PostAsJsonAsync("/api/auth/email/verify", new { email = "listener@test.gr", code = "000000" });
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Library_requires_sign_in()
    {
        var response = await factory.CreateClient().GetAsync("/api/me/follows");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Listener_cannot_use_admin_api()
    {
        var client = await SignInAsync("listener@test.gr", "222222");
        var response = await client.GetAsync("/api/admin/stats");
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Follow_shows_up_in_library_and_account_deletion_removes_it()
    {
        var client = await SignInAsync("deleteme@test.gr", "333333");

        var show = await client.GetFromJsonAsync<JsonElement>("/api/shows/washed-out", Json);
        var showId = show.GetProperty("id").GetString();

        (await client.PutAsync($"/api/me/follows/{showId}", null)).EnsureSuccessStatusCode();
        var follows = await client.GetFromJsonAsync<JsonElement>("/api/me/follows", Json);
        Assert.Contains(follows.EnumerateArray(), f => f.GetProperty("id").GetString() == showId);

        (await client.DeleteAsync("/api/me")).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/me")).StatusCode);
    }

    [Fact]
    public async Task Admin_can_create_a_special_broadcast_that_appears_on_the_schedule()
    {
        var admin = await SignInAsync("admin@test.gr", "111111");
        var start = DateTimeOffset.UtcNow.AddDays(2).Date.AddHours(16);

        var created = await admin.PostAsJsonAsync("/api/admin/schedule/overrides", new
        {
            kind = "special", startsAt = new DateTimeOffset(start, TimeSpan.Zero), endsAt = new DateTimeOffset(start.AddHours(1), TimeSpan.Zero), title = "Live from Gazi",
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var days = await admin.GetFromJsonAsync<JsonElement>("/api/schedule?days=4", Json);
        var titles = days.EnumerateArray().SelectMany(d => d.GetProperty("items").EnumerateArray()).Select(i => i.GetProperty("title").GetString());
        Assert.Contains("Live from Gazi", titles);
    }
}
