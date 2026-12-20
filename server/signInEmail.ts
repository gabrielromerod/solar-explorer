import { signInMinutes } from '../shared/routes.ts'

/** One destination in both formats. Never add analytics to sign-in URLs. */
export function signInEmail(url: string) {
  const subject = 'Sign in to Solar Explorer'
  const instructions = `Open this link in the browser where you requested it. It works once and expires in ${signInMinutes} minutes.`
  const safety = 'If you didn’t request this link, you can ignore this email.'
  const href = url
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
  return {
    subject,
    text: `${instructions}\n\n${safety}\n\n${subject}: ${url}`,
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${subject}</title></head>
<body style="margin:0;background:#f4f1ec;color:#17191b;font:16px/1.55 Arial,sans-serif">
<main style="max-width:480px;margin:24px auto;padding:28px;background:#fff;border-top:5px solid #f96302">
<strong>Solar Explorer</strong>
<h1 style="font-size:26px;line-height:1.2">Your sign-in link</h1>
<p>${instructions}</p>
<p style="margin:26px 0"><a href="${href}" style="display:inline-block;background:#17191b;color:white;padding:14px 22px;font-weight:bold;text-decoration:underline">${subject}</a></p>
<p style="color:#5c5f62">${safety}</p>
</main></body></html>`,
  }
}
