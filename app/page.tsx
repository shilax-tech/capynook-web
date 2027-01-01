import Link from 'next/link'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/server'
import { mediaUrl } from '@/lib/media'

export const revalidate = 3600

type Cover = { id: string; title: string; cover_url: string }
type Shelf = { id: string; name: string; covers: Cover[] }

// The shop window introduces three worlds. "Caper the Capybara" is the name this page has
// always used for The Capy Series; the other two match their series names. Ids are what
// /library?series= filters on.
const FEATURED_SERIES: { id: string; name: string }[] = [
  { id: 'ccf7475b-94b1-4e1d-93e0-903b13e28ded', name: 'Caper the Capybara' },
  { id: 'e2a3027c-867a-4dc0-a616-e58ac8eba115', name: 'The Worst Dragon' },
  { id: 'bc842098-6c63-4ecd-b597-8ce3d8f004db', name: 'The Substitute Planet' },
]

/**
 * The shop window said "700+ Stories" while the library held 2,741, which undersells the
 * whole thing by a factor of four. Counted rather than typed, so it cannot drift again.
 * Free books are counted separately because "free" is the actual offer on this page.
 *
 * Each featured series contributes its first five secular books, in book-number order, so
 * the fans read as the start of a series rather than a random handful.
 */
async function stats() {
  const fallback = { stories: '2,700+', series: 67, free: 100, shelves: [] as Shelf[] }
  try {
    const supabase = await createClient()

    const [{ count: books }, { data: series }, ...featured] = await Promise.all([
      supabase.from('books').select('id', { count: 'exact', head: true }),
      supabase.from('series').select('id, name, is_free'),
      ...FEATURED_SERIES.map(s =>
        supabase
          .from('books')
          .select('id, title, cover_url')
          .eq('series_id', s.id)
          .eq('platform', 'secular')
          .not('cover_url', 'is', null)
          .or('cover_url.like.http%,cover_url.like./img/%')
          .order('book_number')
          .limit(5),
      ),
    ])

    const freeIds = (series ?? []).filter(s => s.is_free).map(s => s.id)

    const { count: free } = freeIds.length
      ? await supabase.from('books').select('id', { count: 'exact', head: true }).in('series_id', freeIds)
      : { count: 0 }

    const shelves = FEATURED_SERIES.map((s, i) => ({
      id: s.id,
      name: s.name,
      covers: ((featured[i]?.data ?? []) as Cover[]).map(c => ({ ...c, cover_url: mediaUrl(c.cover_url) ?? c.cover_url })),
    })).filter(s => s.covers.length > 0)

    return {
      stories: books ? `${(Math.floor(books / 100) * 100).toLocaleString()}+` : fallback.stories,
      series: series?.length ?? fallback.series,
      free: free ?? fallback.free,
      shelves,
    }
  } catch {
    return fallback
  }
}

function BookFan({ shelf, eager }: { shelf: Shelf; eager: boolean }) {
  const { covers } = shelf
  return (
    <div>
      {/* Sized to FIT rather than to scroll. Fixed-width cards plus gaps plus the rotation
          bleed overflowed at 800px and clipped the outer two, which is worse than smaller
          covers. Five at 112px clears it with room to spare. */}
      <div className="flex justify-center items-end gap-2 sm:gap-4 pb-4 px-2">
        {covers.map((b, i) => {
          const mid = (covers.length - 1) / 2
          const off = i - mid
          return (
            <Link
              key={b.id}
              href={`/book/${b.id}`}
              title={b.title}
              className="group shrink-0 transition-transform duration-200 hover:-translate-y-2 hover:rotate-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-600 rounded-lg"
              style={{
                transform: `rotate(${off * 2}deg) translateY(${Math.abs(off) * 6}px)`,
                zIndex: 10 - Math.abs(Math.round(off)),
              }}
            >
              <div className="relative w-16 sm:w-24 md:w-28 aspect-[2/3] rounded-lg overflow-hidden shadow-md ring-1 ring-amber-900/10 group-hover:shadow-xl transition-shadow">
                <Image
                  src={b.cover_url}
                  alt={b.title}
                  fill
                  priority={eager && i < 3}
                  sizes="(max-width: 640px) 64px, (max-width: 768px) 96px, 112px"
                  className="object-cover"
                />
              </div>
            </Link>
          )
        })}
      </div>
      <p className="text-center text-sm mt-3">
        <Link
          href={`/library?series=${shelf.id}`}
          className="text-amber-600 hover:text-amber-800 underline-offset-4 hover:underline transition-colors"
        >
          From <span className="font-medium text-amber-800">{shelf.name}</span> — free to read
        </Link>
      </p>
    </div>
  )
}

export default async function Home() {
  const { stories, series, shelves } = await stats()

  return (
    <main className="min-h-screen flex flex-col items-center px-6 py-14 sm:py-20">
      <div className="w-full max-w-3xl text-center">
        <Image
          src="/logo.png"
          alt=""
          width={132}
          height={132}
          priority
          className="mx-auto mb-5 w-24 h-24 sm:w-32 sm:h-32"
        />
        <h1 className="text-5xl sm:text-6xl font-bold text-amber-900 tracking-tight">CapyNook</h1>
        <p className="mt-4 text-lg sm:text-xl text-amber-700 max-w-xl mx-auto leading-relaxed">
          A cozy nook of beautifully written children&apos;s stories, ready to read together.
        </p>

        <div className="mt-9 flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/library"
            className="bg-amber-500 hover:bg-amber-600 text-white font-semibold px-8 py-4 rounded-2xl text-lg transition-colors shadow-sm"
          >
            Start Reading Free
          </Link>
        </div>
        {/* Every book is free now (paywall removed 2026-10-25), so the offer is the whole
            library, and the gift-code link went with the subscription it unlocked. */}
        <p className="mt-4 text-sm text-amber-600">
          Every book free, no card needed.
        </p>
      </div>

      {/* Three shelves, stacked. Same fan as before, one series each, so the range of
          worlds shows up without crowding the title. A shelf with no covers is left out
          rather than rendering an empty row. */}
      {shelves.length > 0 && (
        <section
          className="w-full max-w-4xl mt-16 flex flex-col gap-12 sm:gap-16"
          aria-label="Featured series"
        >
          {shelves.map((shelf, i) => (
            <BookFan key={shelf.id} shelf={shelf} eager={i === 0} />
          ))}
        </section>
      )}

      <div className="w-full max-w-3xl mt-16 grid grid-cols-1 sm:grid-cols-3 gap-5 text-amber-800">
        <div className="bg-white rounded-2xl p-6 shadow-sm text-center">
          <div className="text-3xl mb-2">📖</div>
          <div className="font-semibold">{stories} Stories</div>
          <div className="text-sm text-amber-600">Across {series} series</div>
        </div>
        <div className="bg-white rounded-2xl p-6 shadow-sm text-center">
          <div className="text-3xl mb-2">🎨</div>
          <div className="font-semibold">Illustrated Covers</div>
          <div className="text-sm text-amber-600">Hand-styled for every series</div>
        </div>
        <div className="bg-white rounded-2xl p-6 shadow-sm text-center">
          <div className="text-3xl mb-2">🌙</div>
          <div className="font-semibold">Built for Bedtime</div>
          <div className="text-sm text-amber-600">One story, start to finish</div>
        </div>
      </div>

      <p className="mt-14 text-sm text-amber-600/80">Stories by Herman Finch</p>
    </main>
  )
}
