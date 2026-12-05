using System.ComponentModel.DataAnnotations;
using System.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;
using Zenance.Web.Services;

namespace Zenance.Web.Pages.Account;

[AllowAnonymous]
public sealed class ForgotPasswordModel(
    UserManager<IdentityUser> userManager,
    PasswordResetEmailSender emailSender,
    ILogger<ForgotPasswordModel> logger,
    IWebHostEnvironment environment) : PageModel
{
    [BindProperty]
    public ForgotPasswordInput Input { get; set; } = new();

    public bool EmailConfigured => emailSender.IsConfigured;

    public bool LocalRecoveryAvailable => environment.IsDevelopment() &&
        HttpContext.Connection.RemoteIpAddress is { } remoteAddress && IPAddress.IsLoopback(remoteAddress);

    public bool EmailSent { get; private set; }

    public async Task<IActionResult> OnPostAsync(CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            return Page();
        }

        if (!emailSender.IsConfigured)
        {
            ModelState.AddModelError(string.Empty, "Password reset email is not configured for this app. Set up SMTP User Secrets, then try again.");
            return Page();
        }

        var user = await userManager.FindByEmailAsync(Input.Email);
        if (user is not null)
        {
            var token = await userManager.GeneratePasswordResetTokenAsync(user);
            var resetUrl = Url.Page(
                "/Account/ResetPassword",
                pageHandler: null,
                values: new { email = Input.Email, token },
                protocol: Request.Scheme);

            if (string.IsNullOrWhiteSpace(resetUrl))
            {
                logger.LogError("Could not generate the password reset URL.");
                ModelState.AddModelError(string.Empty, "The reset link could not be generated. Try again later.");
                return Page();
            }

            try
            {
                await emailSender.SendAsync(Input.Email, resetUrl, cancellationToken);
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                logger.LogError(exception, "Failed to send a password reset email.");
                ModelState.AddModelError(string.Empty, "The reset email could not be sent. Check the email configuration and try again.");
                return Page();
            }
        }

        EmailSent = true;
        return Page();
    }

    public sealed class ForgotPasswordInput
    {
        [Required]
        [EmailAddress]
        public string Email { get; set; } = string.Empty;
    }
}
