declare module '#app' {
  interface PageMeta {
    /** Capability the active company must have to open the page (see middleware/auth.ts). */
    requires?: 'can_buy' | 'can_sell' | 'can_deliver'
    /** Page works on the active company (settings etc.) and needs one to exist. */
    needsCompany?: boolean
  }
}

export {}
