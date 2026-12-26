import type { ComparedRoute } from './schemas'

/** The text shown in place of an amount. A route whose amounts have all ended is waiting for a new one. */
export function payRule({ id, pay }: Pick<ComparedRoute, 'id' | 'pay'>): string {
  if (pay.length) return 'unconfirmed'
  return id === 'at-shortage' ? 'compare.pay.agreement' : id === 'de-oc' ? 'compare.pay.funds' : 'compare.pay.none'
}

export function languageRule({ id, language }: Pick<ComparedRoute, 'id' | 'language'>): string {
  if (!language) return 'unconfirmed'
  return language === 'not_listed' ? 'compare.language.not_listed' : `route.${id}.language`
}
