using System.ComponentModel.DataAnnotations;
using System.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace Zenance.Web.Pages.Account;

[AllowAnonymous]
public sealed class LocalPasswordResetModel(
    UserManager<IdentityUser> userManager,
    IWebHostEnvironment environment) : PageModel
{
    [BindProperty]
    public LocalPasswordResetInput Input { get; set; } = new();

    public bool ResetComplete { get; private set; }

    public IActionResult OnGet() => IsLocalDevelopmentRequest() ? Page() : NotFound();

    public async Task<IActionResult> OnPostAsync()
    {
        if (!IsLocalDevelopmentRequest())
        {
            return NotFound();
        }

        if (!ModelState.IsValid)
        {
            return Page();
        }

        var user = await userManager.FindByEmailAsync(Input.Email);
        if (user is null)
        {
            ModelState.AddModelError(string.Empty, "No account was found with that email address.");
            return Page();
        }

        var token = await userManager.GeneratePasswordResetTokenAsync(user);
        var result = await userManager.ResetPasswordAsync(user, token, Input.Password);
        if (!result.Succeeded)
        {
            foreach (var error in result.Errors)
            {
                ModelState.AddModelError(string.Empty, error.Description);
            }

            return Page();
        }

        ResetComplete = true;
        return Page();
    }

    private bool IsLocalDevelopmentRequest() =>
        environment.IsDevelopment() &&
        HttpContext.Connection.RemoteIpAddress is { } remoteAddress &&
        IPAddress.IsLoopback(remoteAddress);

    public sealed class LocalPasswordResetInput
    {
        [Required]
        [EmailAddress]
        public string Email { get; set; } = string.Empty;

        [Required]
        [StringLength(100, MinimumLength = 12)]
        [DataType(DataType.Password)]
        public string Password { get; set; } = string.Empty;

        [Required]
        [Compare(nameof(Password))]
        [DataType(DataType.Password)]
        public string ConfirmPassword { get; set; } = string.Empty;
    }
}
