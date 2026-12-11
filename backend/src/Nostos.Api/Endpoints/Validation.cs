namespace Nostos.Api.Endpoints;

internal static class Validation
{
    /// <summary>Returns a 400 validation problem for the failed checks, or null when all pass.</summary>
    public static IResult? Check(params (bool Failed, string Field, string Message)[] checks)
    {
        var errors = checks
            .Where(c => c.Failed)
            .GroupBy(c => c.Field)
            .ToDictionary(g => g.Key, g => g.Select(c => c.Message).ToArray());
        return errors.Count == 0 ? null : TypedResults.ValidationProblem(errors);
    }

    public static bool IsEmail(string? value) =>
        !string.IsNullOrWhiteSpace(value) && value.Length <= 320 &&
        System.Net.Mail.MailAddress.TryCreate(value.Trim(), out var address) && address.Address == value.Trim();

    public static (int Page, int PageSize) Paging(int? page, int? pageSize, int max = 50) =>
        (Math.Max(1, page ?? 1), Math.Clamp(pageSize ?? 20, 1, max));
}
