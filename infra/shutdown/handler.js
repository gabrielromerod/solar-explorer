export async function handle(event, env, request) {
  const message = JSON.parse(
    Buffer.from(event.data.message.data, 'base64').toString(),
  )
  if (
    !env.TARGET_PROJECT ||
    !env.BUDGET_NAME ||
    message.budgetDisplayName !== env.BUDGET_NAME ||
    message.currencyCode !== 'USD' ||
    message.budgetAmount !== 1 ||
    !Number.isFinite(message.costAmount) ||
    message.costAmount < 1
  )
    return
  const token = await request(
    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
    {
      headers: { 'Metadata-Flavor': 'Google' },
    },
  )
  if (!token.ok) throw new Error('Cannot authenticate billing handler')
  const { access_token } = await token.json()
  const result = await request(
    'https://cloudbilling.googleapis.com/v1/projects/' +
      env.TARGET_PROJECT +
      '/billingInfo',
    {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ' + access_token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ billingAccountName: '' }),
    },
  )
  if (!result.ok) throw new Error('Billing disconnect failed')
}
