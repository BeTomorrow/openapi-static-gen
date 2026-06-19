import { SeoProps } from '../common/seo/types.js'

export type LegalDocumentType =
  | 'privacy_policy'
  | 'legal_notice'
  | 'terms_of_sales'
  | 'terms_of_service'

export type DocumentType = LegalDocumentType

type LegalDocumentTitle = { title: string }

export type LegalDocumentData = SeoProps & LegalDocumentTitle & {
  [K in DocumentType]?: string
}

export type DocumentRecord = {
  [K in DocumentType]?: string
}
