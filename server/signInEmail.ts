import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { signInMinutes } from '../shared/routes.ts'
import { appOrigin, pagesFolder } from './settings.ts'

// Vite copies public assets into the website folder packaged with the server.
const assets = existsSync('public/assets')
  ? 'public/assets'
  : join(pagesFolder, 'assets')
const attachments = ['solar-explorer-v1', 'solar-sunrise-v1'].map((id) => ({
  filename: id + '.png',
  content_id: id,
  content_type: 'image/png',
  content: readFileSync(join(assets, id + '.png'), 'base64'),
}))

/** Keep the single-use URL out of the subject, inbox preview and artwork. */
export function signInEmail(url: string) {
  const subject = 'Sign in to Solar Explorer'
  const instructions =
    'Open this link in the same browser you used to request it.'
  const expiry = `Your link works once and expires in ${signInMinutes} minutes.`
  const safety =
    'If you didn’t request this link, you can ignore this email. Never share your sign-in link.'
  const signature = 'Sent by the Solar Explorer app'
  const website = new URL(appOrigin).host
  const href = url
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
  return {
    subject,
    attachments,
    text: `${subject}\n\n${instructions} ${expiry}\n\n${url}\n\n${safety}\n\n${signature}\n${appOrigin}`,
    html: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${subject}</title>
<style>
@media screen and (max-width:480px) {
  .inset { padding:24px 20px !important }
  .brand { padding-left:20px !important }
  .sunrise { display:none !important }
}
</style>
</head>
<body style="margin:0;background:#f4f1ec;color:#17191b;font-family:Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${expiry}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f4f1ec">
<tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:536px;border-radius:12px">
<tr><td bgcolor="#17191b" style="border-radius:12px 12px 0 0;border-bottom:4px solid #f96302">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
  <tr>
    <td class="brand" width="44" style="padding:24px 12px 24px 32px">
      <img src="cid:solar-explorer-v1" width="44" height="44" alt="" style="display:block;border-radius:50%">
    </td>
    <td style="color:#ffffff;font:bold 22px/26px Arial,sans-serif;letter-spacing:-0.8px">Solar Explorer</td>
    <td class="sunrise" width="165" valign="bottom"><img src="cid:solar-sunrise-v1" width="165" height="88" alt="" style="display:block"></td>
  </tr>
  </table>
</td></tr>
<tr><td class="inset" style="padding:32px;font:16px/24px Arial,sans-serif;color:#17191b">
  <h1 style="margin:0 0 12px;font:bold 30px/36px Arial,sans-serif;letter-spacing:-0.8px">Your sign-in link</h1>
  <p style="margin:0 0 24px">${instructions}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
  <tr><td align="center" bgcolor="#f96302" style="border-radius:6px;mso-padding-alt:16px">
    <a href="${href}" style="display:block;padding:16px 8px;color:#17191b;font:bold 17px/22px Arial,sans-serif;text-decoration:none">${subject} &rarr;</a>
  </td></tr>
  </table>
  <p style="margin:12px 0 24px;text-align:center;color:#5c5f62;font-size:14px;line-height:21px">${expiry}</p>
  <p style="margin:0;border-top:1px solid #dedbd6;padding-top:20px;color:#5c5f62;font-size:14px;line-height:21px">${safety}</p>
</td></tr>
<tr><td align="center" bgcolor="#f4f1ec" style="padding:20px 0;color:#5c5f62;font:14px/21px Arial,sans-serif">
  ${signature}<br>
  <a href="${appOrigin}" style="color:#17191b;text-decoration:underline;font-weight:bold">${website}</a>
</td></tr>
</table>
</td></tr>
</table>
</body></html>`,
  }
}
