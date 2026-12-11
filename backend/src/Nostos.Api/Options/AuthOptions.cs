using System.ComponentModel.DataAnnotations;

namespace Nostos.Api.Options;

public sealed class AuthOptions
{
    public const string Section = "Auth";

    public JwtOptions Jwt { get; set; } = new();
    public AppleAuthOptions Apple { get; set; } = new();
    public GoogleAuthOptions Google { get; set; } = new();
    public EmailCodeOptions EmailCode { get; set; } = new();

    /// <summary>Users signing in with one of these e-mails get the Admin role.</summary>
    public List<string> AdminEmails { get; set; } = [];
}

public sealed class JwtOptions
{
    public string Issuer { get; set; } = "nostos-api";
    public string Audience { get; set; } = "nostos-app";

    [MinLength(32, ErrorMessage = "Auth:Jwt:SigningKey must be at least 32 characters.")]
    public string SigningKey { get; set; } = "";

    public int AccessTokenMinutes { get; set; } = 30;
    public int RefreshTokenDays { get; set; } = 60;
}

public sealed class AppleAuthOptions
{
    public bool Enabled { get; set; } = true;

    /// <summary>iOS bundle identifiers (and Services IDs) accepted as the identity token audience.</summary>
    public List<string> Audiences { get; set; } = ["gr.nostosradio.app"];

    public string Issuer { get; set; } = "https://appleid.apple.com";
    public string MetadataUrl { get; set; } = "https://appleid.apple.com/.well-known/openid-configuration";
}

public sealed class GoogleAuthOptions
{
    public bool Enabled { get; set; }

    /// <summary>OAuth client IDs accepted as the ID token audience (the Web client ID used by the app).</summary>
    public List<string> ClientIds { get; set; } = [];
}

public sealed class EmailCodeOptions
{
    public bool Enabled { get; set; } = true;
    public int CodeLength { get; set; } = 6;
    public int ExpiryMinutes { get; set; } = 10;
    public int MaxAttempts { get; set; } = 5;

    /// <summary>Fixed codes for store reviewers (App Review / Play review need a working demo login).</summary>
    public List<ReviewAccount> ReviewAccounts { get; set; } = [];
}

public sealed class ReviewAccount
{
    public string Email { get; set; } = "";
    public string Code { get; set; } = "";
}
