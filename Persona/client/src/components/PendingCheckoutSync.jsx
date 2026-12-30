"use client"

import { useEffect } from "react"
import { reconcilePendingCheckout } from "@/lib/pending-checkout"

// Removes paid items from the cart when the customer comes back to the shop
// by any route: a new visit, the browser Back button, or another tab.
export default function PendingCheckoutSync() {
  useEffect(() => {
    const sync = () => {
      // The success page verifies the payment itself. A second request at the
      // same time could send the order emails twice.
      if (window.location.pathname.startsWith("/order/success")) return
      reconcilePendingCheckout()
    }

    const onPageShow = e => {
      if (e.persisted) sync()
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") sync()
    }

    sync()
    window.addEventListener("pageshow", onPageShow)
    document.addEventListener("visibilitychange", onVisible)

    return () => {
      window.removeEventListener("pageshow", onPageShow)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [])

  return null
}
