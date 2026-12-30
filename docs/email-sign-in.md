# Configure Align email sign-in

Align uses Supabase Auth to send sign-in links. Supabase's default mail service sends only to project team members. Configure custom SMTP to send to other inboxes, including Hotmail. A Google Cloud OAuth client is only relevant if Align adds Google sign-in.

## Connect Resend to Supabase

1. In Resend, add a domain or subdomain you control, such as `auth.example.com`. Add the DNS records that Resend supplies, then wait for the domain status to show **Verified**. [Resend domain setup](https://resend.com/docs/add-a-domain)
2. Create a Resend API key with **Sending access** for that domain. Keep click tracking disabled so Resend preserves the sign-in link. [Resend API keys](https://resend.com/docs/create-an-api-key) · [Tracking settings](https://resend.com/docs/dashboard/domains/tracking)
3. In the Supabase project, open **Authentication → Email → SMTP Settings**. Enable custom SMTP, enter these values, and save them. [Supabase SMTP settings](https://supabase.com/dashboard/project/_/auth/smtp)

| Supabase field | Value |
| --- | --- |
| Sender email address | An address on the verified domain, such as `no-reply@auth.example.com` |
| Sender name | `Align` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | The Resend API key from step 2 |

Enter the key in Supabase only. The browser and MCP server use the Supabase publishable key. [Resend SMTP guide for Supabase](https://resend.com/docs/send-with-supabase-smtp)

## Confirm email and redirect settings

1. Under **Authentication → Sign In / Providers → Email**, enable the Email provider and keep email confirmation enabled. Allow new users to sign up if they should be able to create an account in the browser.
2. Under **Authentication → URL Configuration**, use `https://vinci-i.github.io/Align/` as the production **Site URL**. Permit that exact URL under **Redirect URLs**, including the `/Align/` path and trailing slash. Keep any other existing trusted redirects. [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
3. Add `http://127.0.0.1:53682/callback` as a separate exact redirect URL for MCP sign-in. For a test project, use the exact base URL of the test app as its Site URL and browser redirect.
4. In **Authentication → Email → Templates**, confirm that **Confirm signup** and **Magic Link** use `{{ .ConfirmationURL }}` as the link target. Supabase uses the signup template for new accounts and the magic link template for existing accounts. [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates)

## Check delivery and sign-in

Use a test inbox outside the Supabase project team so the check covers custom delivery. Use a separate Supabase test project first, and set both browser and MCP settings to that project. [Browser settings](../README.md) · [MCP settings](mcp.md#3-configure-your-agent)

Wait at least 60 seconds between requests to the same inbox, or longer if your project uses a longer interval. [Supabase Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)

1. In a signed-out browser, open Align, enter the test email, and select **Email me a sign-in link**. Confirm the message arrives from your verified sender. Open the link and check that Align opens the test account's notebook. Sign out and repeat to check the returning-user link.
2. With that account already created, run `npm run mcp:login` on your computer and enter the same email. Open the new link on that computer within five minutes, while the command runs. Check that the browser says **Align is connected** and the terminal says **Align connected**.
3. Start the [configured MCP client](mcp.md#3-configure-your-agent). Request a notebook list and confirm it returns entries for the test account or an empty list for a new notebook.

If the email does not arrive, check the Supabase Auth logs, the Resend delivery log, and the inbox's junk folder. If the MCP link opens the website, check the exact loopback URL under **Redirect URLs**. Request a fresh link after you correct the configuration.
