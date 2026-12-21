export const pages = ['Today', 'Wardrobe', 'Collection', 'Journal'] as const
export type Page = typeof pages[number]
export const hashFor = (page: Page) => '#/' + page.toLowerCase()
export const matchPage = (hash: string) => pages.find(page => hashFor(page) === hash)
export const pageFor = (hash: string) => matchPage(hash) ?? 'Today'
