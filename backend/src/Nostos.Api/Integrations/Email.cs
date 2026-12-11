using MailKit;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Options;
using MimeKit;
using Nostos.Api.Options;

namespace Nostos.Api.Integrations;

public interface IEmailSender
{
    Task SendAsync(string to, string subject, string textBody, CancellationToken ct);
}

/// <summary>Sends via SMTP when Integrations:Smtp:Enabled, otherwise logs the message (development).</summary>
public sealed class SmtpEmailSender(IOptionsMonitor<SmtpOptions> options, IHostEnvironment env, ILogger<SmtpEmailSender> logger) : IEmailSender
{
    public async Task SendAsync(string to, string subject, string textBody, CancellationToken ct)
    {
        var smtp = options.CurrentValue;
        if (!smtp.Enabled)
        {
            if (env.IsDevelopment())
                logger.LogWarning("SMTP disabled. E-mail to {To}: {Subject} | {Body}", to, subject, textBody);
            else
                logger.LogError("SMTP disabled; could not send e-mail '{Subject}'. Configure Integrations:Smtp.", subject);
            return;
        }

        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(smtp.FromName, smtp.FromAddress));
        message.To.Add(MailboxAddress.Parse(to));
        message.Subject = subject;
        message.Body = new TextPart("plain") { Text = textBody };

        using var client = new SmtpClient();
        await client.ConnectAsync(smtp.Host, smtp.Port, smtp.UseStartTls ? SecureSocketOptions.StartTls : SecureSocketOptions.Auto, ct);
        if (!string.IsNullOrEmpty(smtp.Username))
            await client.AuthenticateAsync(smtp.Username, smtp.Password ?? "", ct);
        await client.SendAsync(new SendRequest(message), ct);
        await client.DisconnectAsync(true, ct);
    }
}
