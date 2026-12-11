using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Nostos.Api.Data;
using Nostos.Api.Domain;
using Nostos.Api.Options;

namespace Nostos.Api.Auth;

public sealed record IssuedTokens(string AccessToken, DateTimeOffset AccessTokenExpiresAt, string RefreshToken, DateTimeOffset RefreshTokenExpiresAt);

public sealed class TokenService(NostosDbContext db, IOptionsMonitor<AuthOptions> options, TimeProvider clock)
{
    public static SymmetricSecurityKey SigningKey(JwtOptions jwt) => new(Encoding.UTF8.GetBytes(jwt.SigningKey));

    public async Task<IssuedTokens> IssueAsync(AppUser user, CancellationToken ct)
    {
        var jwt = options.CurrentValue.Jwt;
        var now = clock.GetUtcNow();
        var accessExpires = now.AddMinutes(jwt.AccessTokenMinutes);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N")),
            new("name", user.DisplayName),
            new("role", user.Role.ToString()),
        };
        if (user.Email is not null) claims.Add(new Claim(JwtRegisteredClaimNames.Email, user.Email));

        var token = new JwtSecurityToken(
            issuer: jwt.Issuer,
            audience: jwt.Audience,
            claims: claims,
            notBefore: now.UtcDateTime,
            expires: accessExpires.UtcDateTime,
            signingCredentials: new SigningCredentials(SigningKey(jwt), SecurityAlgorithms.HmacSha256));

        var refresh = NewRefreshToken();
        var refreshExpires = now.AddDays(jwt.RefreshTokenDays);
        db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            TokenHash = Hash(refresh),
            CreatedAt = now,
            ExpiresAt = refreshExpires,
        });
        await db.SaveChangesAsync(ct);

        return new IssuedTokens(new JwtSecurityTokenHandler().WriteToken(token), accessExpires, refresh, refreshExpires);
    }

    /// <summary>Rotates a refresh token. Re-use of an already rotated token revokes every session of that user.</summary>
    public async Task<(AppUser User, IssuedTokens Tokens)?> RefreshAsync(string refreshToken, CancellationToken ct)
    {
        var hash = Hash(refreshToken);
        var now = clock.GetUtcNow();
        var stored = await db.RefreshTokens.Include(t => t.User).FirstOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (stored is null) return null;

        if (stored.RevokedAt is not null)
        {
            if (stored.ReplacedByHash is not null)
            {
                await db.RefreshTokens
                    .Where(t => t.UserId == stored.UserId && t.RevokedAt == null)
                    .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, now), ct);
            }
            return null;
        }

        if (stored.ExpiresAt <= now || stored.User.IsBanned) return null;

        var issued = await IssueAsync(stored.User, ct);
        stored.RevokedAt = now;
        stored.ReplacedByHash = Hash(issued.RefreshToken);
        stored.User.LastSeenAt = now;
        await db.SaveChangesAsync(ct);
        return (stored.User, issued);
    }

    public async Task RevokeAsync(string refreshToken, CancellationToken ct)
    {
        var hash = Hash(refreshToken);
        await db.RefreshTokens
            .Where(t => t.TokenHash == hash && t.RevokedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, clock.GetUtcNow()), ct);
    }

    public static string Hash(string value) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));

    private static string NewRefreshToken() =>
        Base64UrlEncoder.Encode(RandomNumberGenerator.GetBytes(48));
}
