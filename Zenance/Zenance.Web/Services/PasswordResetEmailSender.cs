using System.Net;
using System.Net.Mail;

namespace Zenance.Web.Services;

public sealed class PasswordResetEmailSender(IConfiguration configuration, ILogger<PasswordResetEmailSender> logger)
{
    private readonly IConfiguration _configuration = configuration;

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(_configuration["Email:SmtpHost"]) &&
        !string.IsNullOrWhiteSpace(_configuration["Email:FromAddress"]);

    public async Task SendAsync(string email, string resetLink, CancellationToken cancellationToken = default)
    {
        var host = _configuration["Email:SmtpHost"];
        var fromAddress = _configuration["Email:FromAddress"];
        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(fromAddress))
        {
            throw new InvalidOperationException("Password reset email is not configured. Set Email:SmtpHost and Email:FromAddress.");
        }

        var port = _configuration.GetValue("Email:SmtpPort", 587);
        var username = _configuration["Email:UserName"];
        var password = _configuration["Email:Password"];
        var enableSsl = _configuration.GetValue("Email:EnableSsl", true);

#pragma warning disable SYSLIB0014
        using var client = new SmtpClient(host, port)
        {
            EnableSsl = enableSsl,
            DeliveryMethod = SmtpDeliveryMethod.Network,
            UseDefaultCredentials = false
        };
#pragma warning restore SYSLIB0014

        if (!string.IsNullOrWhiteSpace(username))
        {
            client.Credentials = new NetworkCredential(username, password);
        }

        using var message = new MailMessage(fromAddress, email)
        {
            Subject = "Reset your Zenance password",
            Body = $"We received a request to reset your Zenance password. Use this link to choose a new password:\r\n\r\n{resetLink}\r\n\r\nIf you did not request this, you can ignore this message.",
            IsBodyHtml = false
        };

        cancellationToken.ThrowIfCancellationRequested();
        await client.SendMailAsync(message, cancellationToken);
        logger.LogInformation("Password reset email sent.");
    }
}
