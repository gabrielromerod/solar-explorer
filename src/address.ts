export function addressZip(address?: string) {
  return address?.trim().match(/(?:^|[\s,])(\d{5})(?:-\d{4})?$/)?.[1]
}
export function billAddress(address?: string, zip?: string) {
  const street = address?.trim()
  return street && zip && !addressZip(street)
    ? street + ' ' + zip
    : (street ?? '')
}

export function matchesHome(
  bill: { address?: string; zip?: string },
  home?: { address: string; zip: string },
) {
  return (
    !!home &&
    (!bill.zip || bill.zip === home.zip) &&
    billAddress(bill.address, bill.zip).toLowerCase() ===
      home.address.toLowerCase()
  )
}
