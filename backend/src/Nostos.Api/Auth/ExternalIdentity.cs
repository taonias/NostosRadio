using System.IdentityModel.Tokens.Jwt;
using Google.Apis.Auth;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;
using Nostos.Api.Options;

namespace Nostos.Api.Auth;

public sealed record ExternalIdentity(string Subject, string? Email, bool EmailVerified, string? Name, string? PictureUrl);

public interface IAppleIdentityValidator
{
    Task<ExternalIdentity?> ValidateAsync(string identityToken, CancellationToken ct);
}

public interface IGoogleIdentityValidator
{
    Task<ExternalIdentity?> ValidateAsync(string idToken, CancellationToken ct);
}

/// <summary>Validates "Sign in with Apple" identity tokens against Apple's published signing keys.</summary>
public sealed class AppleIdentityValidator : IAppleIdentityValidator
{
    private readonly IOptionsMonitor<AuthOptions> _options;
    private readonly ILogger<AppleIdentityValidator> _logger;
    private readonly ConfigurationManager<OpenIdConnectConfiguration> _metadata;

    public AppleIdentityValidator(IOptionsMonitor<AuthOptions> options, ILogger<AppleIdentityValidator> logger)
    {
        _options = options;
        _logger = logger;
        _metadata = new ConfigurationManager<OpenIdConnectConfiguration>(
            options.CurrentValue.Apple.MetadataUrl,
            new OpenIdConnectConfigurationRetriever(),
            new HttpDocumentRetriever { RequireHttps = true });
    }

    public async Task<ExternalIdentity?> ValidateAsync(string identityToken, CancellationToken ct)
    {
        var apple = _options.CurrentValue.Apple;
        try
        {
            var config = await _metadata.GetConfigurationAsync(ct);
            var parameters = new TokenValidationParameters
            {
                ValidIssuer = apple.Issuer,
                ValidAudiences = apple.Audiences,
                IssuerSigningKeys = config.SigningKeys,
                ValidateLifetime = true,
                ClockSkew = TimeSpan.FromMinutes(2),
            };
            var handler = new JwtSecurityTokenHandler { MapInboundClaims = false };
            var principal = handler.ValidateToken(identityToken, parameters, out _);
            var sub = principal.FindFirst("sub")?.Value;
            if (string.IsNullOrEmpty(sub)) return null;
            var email = principal.FindFirst("email")?.Value;
            var verified = principal.FindFirst("email_verified")?.Value is "true" or "True";
            return new ExternalIdentity(sub, email, verified, null, null);
        }
        catch (Exception ex) when (ex is SecurityTokenException or ArgumentException)
        {
            _logger.LogInformation(ex, "Rejected Apple identity token");
            return null;
        }
    }
}

public sealed class GoogleIdentityValidator(IOptionsMonitor<AuthOptions> options, ILogger<GoogleIdentityValidator> logger) : IGoogleIdentityValidator
{
    public async Task<ExternalIdentity?> ValidateAsync(string idToken, CancellationToken ct)
    {
        try
        {
            var payload = await GoogleJsonWebSignature.ValidateAsync(idToken, new GoogleJsonWebSignature.ValidationSettings
            {
                Audience = options.CurrentValue.Google.ClientIds,
            });
            return new ExternalIdentity(payload.Subject, payload.Email, payload.EmailVerified, payload.Name, payload.Picture);
        }
        catch (InvalidJwtException ex)
        {
            logger.LogInformation(ex, "Rejected Google ID token");
            return null;
        }
    }
}
