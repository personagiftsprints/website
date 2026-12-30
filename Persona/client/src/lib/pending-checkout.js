import { verifyPayment } from "@/services/payment.service"

// Remembers which cart items were sent to Stripe. The items can then be removed
// when payment is confirmed, even if the customer never reaches the success page.
const PENDING_KEY = "pending_checkout"
const CART_KEY = "cart"

const HOUR = 60 * 60 * 1000
// Stripe Checkout sessions expire after 24 hours.
const UNPAID_MAX_AGE = 25 * HOUR
// Keep retrying for longer when the payment status could not be read.
const UNKNOWN_MAX_AGE = 7 * 24 * HOUR

const itemKey = item => item.id || `${item.productId}|${item.addedAt || ""}`

const readJSON = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

export const savePendingCheckout = (sessionId, cart) => {
  if (!sessionId) return

  try {
    localStorage.setItem(
      PENDING_KEY,
      JSON.stringify({
        sessionId,
        createdAt: Date.now(),
        items: cart.map(item => ({
          key: itemKey(item),
          quantity: item.quantity || 1
        }))
      })
    )
  } catch (err) {
    // Storage problems must not stop the customer from paying.
    console.error("Could not save pending checkout:", err)
  }
}

// Call only after the payment for sessionId is confirmed.
export const clearPurchasedItems = sessionId => {
  const pending = readJSON(PENDING_KEY, null)
  if (!pending || pending.sessionId !== sessionId) return

  const purchased = new Map(pending.items.map(i => [i.key, i.quantity]))
  const cart = readJSON(CART_KEY, [])

  // Keep anything the customer added after they started this checkout.
  const remaining = cart.flatMap(item => {
    const quantity = (item.quantity || 1) - (purchased.get(itemKey(item)) || 0)
    return quantity > 0 ? [{ ...item, quantity }] : []
  })

  localStorage.setItem(CART_KEY, JSON.stringify(remaining))
  localStorage.removeItem(PENDING_KEY)
  window.dispatchEvent(new Event("cart-updated"))
}

let inFlight = null

export const reconcilePendingCheckout = () => {
  if (inFlight) return inFlight

  const pending = readJSON(PENDING_KEY, null)
  if (!pending?.sessionId) return Promise.resolve()

  inFlight = (async () => {
    let maxAge = UNPAID_MAX_AGE

    try {
      const res = await verifyPayment(pending.sessionId)
      if (res?.status === "paid") {
        clearPurchasedItems(pending.sessionId)
        return
      }
    } catch {
      maxAge = UNKNOWN_MAX_AGE
    }

    const current = readJSON(PENDING_KEY, null)
    if (
      current?.sessionId === pending.sessionId &&
      Date.now() - pending.createdAt > maxAge
    ) {
      localStorage.removeItem(PENDING_KEY)
    }
  })().finally(() => {
    inFlight = null
  })

  return inFlight
}
