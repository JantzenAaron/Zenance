using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace Zenance.Web.Pages.Account;

[Authorize]
public sealed class TwoFactorModel(UserManager<IdentityUser> userManager) : PageModel
{
    [BindProperty]
    public VerificationInput Input { get; set; } = new();

    public bool IsEnabled { get; private set; }

    public string? AuthenticatorKey { get; private set; }

    public string? AuthenticatorUri { get; private set; }

    public int RecoveryCodesRemaining { get; private set; }

    public IEnumerable<string>? RecoveryCodes { get; private set; }

    [TempData]
    public string? StatusMessage { get; set; }

    public async Task<IActionResult> OnGetAsync()
    {
        await LoadPageAsync();
        return Page();
    }

    public async Task<IActionResult> OnPostEnableAsync()
    {
        var user = await GetCurrentUserAsync();
        if (await userManager.GetTwoFactorEnabledAsync(user))
        {
            return RedirectToPage();
        }

        if (!ModelState.IsValid)
        {
            await LoadPageAsync();
            return Page();
        }

        var code = Input.Code.Replace(" ", string.Empty).Replace("-", string.Empty);
        var validCode = await userManager.VerifyTwoFactorTokenAsync(
            user,
            TokenOptions.DefaultAuthenticatorProvider,
            code);
        if (!validCode)
        {
            ModelState.AddModelError(nameof(Input.Code), "The authenticator code is invalid.");
            await LoadPageAsync();
            return Page();
        }

        var result = await userManager.SetTwoFactorEnabledAsync(user, true);
        if (!result.Succeeded)
        {
            AddIdentityErrors(result);
            await LoadPageAsync();
            return Page();
        }

        RecoveryCodes = await userManager.GenerateNewTwoFactorRecoveryCodesAsync(user, 10);
        StatusMessage = "Two-factor authentication is enabled. Save these recovery codes somewhere safe.";
        await LoadPageAsync();
        return Page();
    }

    public async Task<IActionResult> OnPostDisableAsync()
    {
        var user = await GetCurrentUserAsync();
        if (!await userManager.GetTwoFactorEnabledAsync(user))
        {
            return RedirectToPage();
        }

        if (!ModelState.IsValid)
        {
            await LoadPageAsync();
            return Page();
        }

        var code = Input.Code.Replace(" ", string.Empty).Replace("-", string.Empty);
        var validCode = await userManager.VerifyTwoFactorTokenAsync(
            user,
            TokenOptions.DefaultAuthenticatorProvider,
            code);
        if (!validCode)
        {
            ModelState.AddModelError(nameof(Input.Code), "The authenticator code is invalid.");
            await LoadPageAsync();
            return Page();
        }

        var result = await userManager.SetTwoFactorEnabledAsync(user, false);
        if (!result.Succeeded)
        {
            AddIdentityErrors(result);
            await LoadPageAsync();
            return Page();
        }

        StatusMessage = "Two-factor authentication is disabled.";
        await LoadPageAsync();
        return Page();
    }

    private async Task LoadPageAsync()
    {
        var user = await GetCurrentUserAsync();
        IsEnabled = await userManager.GetTwoFactorEnabledAsync(user);
        RecoveryCodesRemaining = await userManager.CountRecoveryCodesAsync(user);

        if (IsEnabled)
        {
            return;
        }

        var key = await userManager.GetAuthenticatorKeyAsync(user);
        if (string.IsNullOrEmpty(key))
        {
            var resetResult = await userManager.ResetAuthenticatorKeyAsync(user);
            if (!resetResult.Succeeded)
            {
                AddIdentityErrors(resetResult);
                return;
            }

            key = await userManager.GetAuthenticatorKeyAsync(user);
        }

        if (string.IsNullOrEmpty(key))
        {
            throw new InvalidOperationException("Identity did not return an authenticator key.");
        }

        AuthenticatorKey = string.Join(" ", Enumerable.Range(0, (key.Length + 3) / 4)
            .Select(index => key.Substring(index * 4, Math.Min(4, key.Length - index * 4))));
        var accountName = Uri.EscapeDataString(user.Email ?? user.UserName ?? "Zenance");
        AuthenticatorUri = $"otpauth://totp/Zenance:{accountName}?secret={key}&issuer=Zenance&digits=6";
    }

    private async Task<IdentityUser> GetCurrentUserAsync()
    {
        return await userManager.GetUserAsync(User)
            ?? throw new InvalidOperationException("The signed-in user could not be found.");
    }

    private void AddIdentityErrors(IdentityResult result)
    {
        foreach (var error in result.Errors)
        {
            ModelState.AddModelError(string.Empty, error.Description);
        }
    }

    public sealed class VerificationInput
    {
        [Required]
        [StringLength(20, MinimumLength = 6)]
        public string Code { get; set; } = string.Empty;
    }
}
