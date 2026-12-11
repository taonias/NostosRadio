using Microsoft.Extensions.Options;
using Nostos.Api.Auth;
using Nostos.Api.Domain;
using Nostos.Api.Options;

namespace Nostos.Api.Endpoints;

public sealed record AppleSignInRequest(string IdentityToken, string? GivenName, string? FamilyName, string? Language);
public sealed record GoogleSignInRequest(string IdToken, string? Language);
public sealed record EmailStartRequest(string Email, string? Language);
public sealed record EmailVerifyRequest(string Email, string Code, string? Language);
public sealed record RefreshRequest(string RefreshToken);

public sealed record AuthUserDto(Guid Id, string? Email, string DisplayName, string? AvatarUrl, UserRole Role, string Language, bool IsNew);
public sealed record AuthResponse(string AccessToken, DateTimeOffset AccessTokenExpiresAt, string RefreshToken, DateTimeOffset RefreshTokenExpiresAt, AuthUserDto User);

public static class AuthEndpoints
{
    public const string RateLimitPolicy = "auth";

    public static void MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var auth = app.MapGroup("/api/auth").WithTags("Auth").RequireRateLimiting(RateLimitPolicy);

        auth.MapPost("/apple", async (AppleSignInRequest request, IAppleIdentityValidator validator, UserAccounts accounts,
            TokenService tokens, IOptionsSnapshot<AuthOptions> options, CancellationToken ct) =>
        {
            if (!options.Value.Apple.Enabled) return Disabled();
            if (Validation.Check((string.IsNullOrWhiteSpace(request.IdentityToken), "identityToken", "Required.")) is { } invalid) return invalid;

            var identity = await validator.ValidateAsync(request.IdentityToken, ct);
            if (identity is null) return TypedResults.Unauthorized();

            var name = string.Join(' ', new[] { request.GivenName, request.FamilyName }.Where(n => !string.IsNullOrWhiteSpace(n)));
            var user = await accounts.SignInAsync(UserAccounts.Provider.Apple, identity.Subject, identity.Email, name, null, request.Language ?? "el", ct);
            return await Issue(user, tokens, ct);
        }).WithSummary("Exchange a Sign in with Apple identity token for API tokens");

        auth.MapPost("/google", async (GoogleSignInRequest request, IGoogleIdentityValidator validator, UserAccounts accounts,
            TokenService tokens, IOptionsSnapshot<AuthOptions> options, CancellationToken ct) =>
        {
            if (!options.Value.Google.Enabled || options.Value.Google.ClientIds.Count == 0) return Disabled();
            if (Validation.Check((string.IsNullOrWhiteSpace(request.IdToken), "idToken", "Required.")) is { } invalid) return invalid;

            var identity = await validator.ValidateAsync(request.IdToken, ct);
            if (identity is null || !identity.EmailVerified) return TypedResults.Unauthorized();

            var user = await accounts.SignInAsync(UserAccounts.Provider.Google, identity.Subject, identity.Email, identity.Name, identity.PictureUrl, request.Language ?? "el", ct);
            return await Issue(user, tokens, ct);
        }).WithSummary("Exchange a Google ID token for API tokens");

        auth.MapPost("/email/start", async (EmailStartRequest request, EmailCodeService codes, IOptionsSnapshot<AuthOptions> options, CancellationToken ct) =>
        {
            if (!options.Value.EmailCode.Enabled) return Disabled();
            if (Validation.Check((!Validation.IsEmail(request.Email), "email", "Enter a valid e-mail address.")) is { } invalid) return invalid;
            await codes.StartAsync(request.Email, request.Language ?? "el", ct);
            return TypedResults.Accepted((string?)null);
        }).WithSummary("E-mail a one-time sign-in code");

        auth.MapPost("/email/verify", async (EmailVerifyRequest request, EmailCodeService codes, UserAccounts accounts,
            TokenService tokens, IOptionsSnapshot<AuthOptions> options, CancellationToken ct) =>
        {
            if (!options.Value.EmailCode.Enabled) return Disabled();
            if (Validation.Check(
                    (!Validation.IsEmail(request.Email), "email", "Enter a valid e-mail address."),
                    (string.IsNullOrWhiteSpace(request.Code), "code", "Required.")) is { } invalid) return invalid;

            var email = await codes.VerifyAsync(request.Email, request.Code, ct);
            if (email is null) return TypedResults.Problem("The code is incorrect or has expired.", statusCode: StatusCodes.Status401Unauthorized);

            var user = await accounts.SignInAsync(UserAccounts.Provider.Email, null, email, null, null, request.Language ?? "el", ct);
            return await Issue(user, tokens, ct);
        }).WithSummary("Verify the e-mailed code and sign in");

        auth.MapPost("/refresh", async (RefreshRequest request, TokenService tokens, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(request.RefreshToken)) return Results.Unauthorized();
            var result = await tokens.RefreshAsync(request.RefreshToken, ct);
            if (result is not { } r) return Results.Unauthorized();
            return TypedResults.Ok(new AuthResponse(r.Tokens.AccessToken, r.Tokens.AccessTokenExpiresAt, r.Tokens.RefreshToken, r.Tokens.RefreshTokenExpiresAt, ToDto(r.User, false)));
        }).WithSummary("Rotate the refresh token");

        auth.MapPost("/logout", async (RefreshRequest request, TokenService tokens, CancellationToken ct) =>
        {
            if (!string.IsNullOrWhiteSpace(request.RefreshToken)) await tokens.RevokeAsync(request.RefreshToken, ct);
            return TypedResults.NoContent();
        });
    }

    private static async Task<IResult> Issue(AppUser user, TokenService tokens, CancellationToken ct)
    {
        if (user.IsBanned) return TypedResults.Problem("This account has been suspended.", statusCode: StatusCodes.Status403Forbidden);
        var issued = await tokens.IssueAsync(user, ct);
        var isNew = user.CreatedAt > DateTimeOffset.UtcNow.AddMinutes(-1);
        return TypedResults.Ok(new AuthResponse(issued.AccessToken, issued.AccessTokenExpiresAt, issued.RefreshToken, issued.RefreshTokenExpiresAt, ToDto(user, isNew)));
    }

    private static AuthUserDto ToDto(AppUser user, bool isNew) =>
        new(user.Id, user.Email, user.DisplayName, user.AvatarUrl, user.Role, user.Language, isNew);

    private static IResult Disabled() =>
        TypedResults.Problem("This sign-in method is not enabled.", statusCode: StatusCodes.Status404NotFound);
}
