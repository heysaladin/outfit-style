'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { Plus, X, Trash2, Shirt, Pencil, Search, Share2, CheckCircle2, ChevronLeft, CalendarDays, ExternalLink, Copy, Check } from 'lucide-react'
import {
  DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, useSortable, rectSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  createOutfit, deleteOutfit, useOutfit, updateOutfit, postOutfit,
  createWardrobeCollection, updateWardrobeCollection, deleteWardrobeCollection, useCollectionItems,
  reorderOutfitItems, reorderCollectionItems, reorderCollections,
} from '@/app/actions'
import type { Outfit, OutfitLog, WardrobeCollection, WardrobeItem, Lookbook } from '@/lib/types'
import { LookbookTab } from './LookbookTab'
import { BottomNav } from '@/components/BottomNav'
import { OCCASIONS } from '@/lib/types'
import { UserAvatarMenu } from '@/components/UserAvatarMenu'
import { calcWorthIt } from '@/lib/worth'
import { cn } from '@/lib/utils'
import { formatDateLabel } from '@/lib/date'
import { backdropDismiss } from '@/lib/backdrop'

interface OutfitsClientProps {
  outfits: Outfit[]
  allItems: WardrobeItem[]
  wardrobeCollections: WardrobeCollection[]
  logs: OutfitLog[]
  lookbooks: Lookbook[]
}

function OutfitCollage({ items }: { items: WardrobeItem[] }) {
  const shown = items.slice(0, 4)
  if (shown.length === 0) return (
    <div className="w-full h-full flex items-center justify-center bg-muted" />
  )
  if (shown.length === 1) return (
    <div className="relative w-full h-full">
      <Image src={shown[0].image_url} alt="" fill className="object-cover" sizes="(max-width: 768px) 50vw, 33vw" />
    </div>
  )
  return (
    <div className="grid grid-cols-2 w-full h-full gap-0.5">
      {shown.map((item, i) => (
        <div key={i} className="overflow-hidden bg-muted relative">
          <Image src={item.image_url} alt={item.name} fill className="object-cover" sizes="(max-width: 768px) 25vw, 15vw" />
        </div>
      ))}
      {shown.length < 4 && Array.from({ length: 4 - shown.length }).map((_, i) => (
        <div key={`empty-${i}`} className="bg-muted" />
      ))}
    </div>
  )
}

export function OutfitThumbCollage({ items }: { items: WardrobeItem[] }) {
  const shown = items.slice(0, 3)
  if (shown.length === 0) return (
    <div className="w-full h-full flex items-center justify-center bg-muted" />
  )
  return (
    <div className="grid grid-cols-2 grid-rows-2 gap-1.5 p-2 w-full h-full box-border">
      <div className="row-span-2 rounded-md overflow-hidden bg-muted relative">
        {shown[0] && <Image src={shown[0].image_url} alt="" fill className="object-cover" sizes="(max-width: 768px) 25vw, 15vw" />}
      </div>
      <div className="rounded-md overflow-hidden bg-muted relative">
        {shown[1] && <Image src={shown[1].image_url} alt="" fill className="object-cover" sizes="(max-width: 768px) 25vw, 15vw" />}
      </div>
      <div className="rounded-md overflow-hidden bg-muted relative">
        {shown[2] && <Image src={shown[2].image_url} alt="" fill className="object-cover" sizes="(max-width: 768px) 25vw, 15vw" />}
      </div>
    </div>
  )
}

export function collectionWorthItProgress(items: WardrobeItem[]): number | null {
  const priced = items.filter(i => i.price && i.price > 0)
  if (priced.length === 0) return null
  const total = priced.reduce((sum, item) => {
    const { worthItProgress } = calcWorthIt({ purchasePrice: item.price, actualUses: item.wear_count, purchaseDate: item.purchase_date, targetOverride: item.target })
    return sum + worthItProgress
  }, 0)
  return total / priced.length
}

export function collectionItemsToJSON(collectionName: string, items: WardrobeItem[]) {
  const clean = <T extends Record<string, unknown>>(obj: T) =>
    Object.fromEntries(
      Object.entries(obj).filter(([, v]) => v !== null && v !== '' && !(Array.isArray(v) && v.length === 0))
    )
  return JSON.stringify({
    collection: collectionName,
    items: items.map(i => clean({
      name: i.name,
      category: i.category,
      subcategory: i.subcategory,
      item_type: i.item_type,
      color: i.color,
      brand: i.brand,
      seasons: i.seasons,
      occasions: i.occasions,
      tags: i.tags,
    })),
  }, null, 2)
}

export function filterItems(items: WardrobeItem[], q: string) {
  if (!q.trim()) return items
  const lq = q.toLowerCase()
  return items.filter(i =>
    [i.name, i.brand, ...(i.tags ?? [])].filter(Boolean).join(' ').toLowerCase().includes(lq)
  )
}

export function ItemPicker({
  allItems,
  selectedIds,
  onToggle,
  search,
  onSearchChange,
}: {
  allItems: WardrobeItem[]
  selectedIds: Set<string>
  onToggle: (id: string) => void
  search: string
  onSearchChange: (v: string) => void
}) {
  const filtered = filterItems(allItems, search)
  return (
    <div>
      <p className="text-muted-foreground text-xs font-medium mb-2">
        Items ({selectedIds.size} selected)
      </p>
      <div className="relative mb-3">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
        <input
          value={search}
          onChange={e => onSearchChange(e.target.value)}
          placeholder="Search by name, brand, tag..."
          className="w-full bg-muted border border-border rounded-xl pl-8 pr-4 py-2.5 text-foreground placeholder:text-muted-foreground text-sm outline-none focus:border-primary transition-colors"
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {filtered.map(item => (
          <button key={item.id} onClick={() => onToggle(item.id)}
            className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all ${selectedIds.has(item.id) ? 'border-primary' : 'border-border'}`}>
            <Image src={item.image_url} alt={item.name} fill className="object-cover" sizes="(max-width: 768px) 33vw, 25vw" />
            {selectedIds.has(item.id) && (
              <div className="absolute inset-0 bg-primary/15 flex items-end justify-center pb-1">
                <div className="w-4 h-4 bg-primary rounded-full flex items-center justify-center">
                  <svg width="8" height="6" viewBox="0 0 8 6" fill="none"><path d="M1 3L3 5L7 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" /></svg>
                </div>
              </div>
            )}
          </button>
        ))}
        {filtered.length === 0 && (
          <p className="col-span-3 text-center text-muted-foreground text-xs py-6">No items found</p>
        )}
      </div>
    </div>
  )
}

export function SortableDetailItem({ item }: { item: WardrobeItem }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id })
  return (
    <div ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}
      {...attributes} {...listeners}
      className="aspect-square rounded-xl overflow-hidden border border-border relative touch-none cursor-grab active:cursor-grabbing">
      <Image src={item.image_url} alt={item.name} fill className="object-cover" sizes="(max-width: 768px) 33vw, 25vw" />
    </div>
  )
}

function SortableCollectionDetailItem({
  item, wcUseMode, isSelected, onToggle,
}: {
  item: WardrobeItem
  wcUseMode: boolean
  isSelected: boolean
  onToggle: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: wcUseMode,
  })
  const { worthItProgress } = item.price && item.price > 0
    ? calcWorthIt({ purchasePrice: item.price, actualUses: item.wear_count, purchaseDate: item.purchase_date, targetOverride: item.target })
    : { worthItProgress: 0 }

  return (
    <button ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}
      {...(wcUseMode ? {} : { ...attributes, ...listeners })}
      onClick={() => wcUseMode ? onToggle() : undefined}
      className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all ${
        wcUseMode
          ? isSelected ? 'border-primary' : 'border-border'
          : 'border-border touch-none cursor-grab active:cursor-grabbing'
      }`}
    >
      <Image src={item.image_url} alt={item.name} fill className="object-cover" sizes="(max-width: 768px) 33vw, 25vw" />
      {wcUseMode && isSelected && (
        <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
          <CheckCircle2 size={24} className="text-primary drop-shadow" />
        </div>
      )}
      {!wcUseMode && item.price && item.price > 0 && (
        <div className="absolute inset-x-0 bottom-0 p-1 bg-gradient-to-t from-black/60 to-transparent">
          <div className="w-full bg-white/30 rounded-full h-1">
            <div className="bg-white rounded-full h-1" style={{ width: `${worthItProgress}%` }} />
          </div>
        </div>
      )}
    </button>
  )
}

function SortableCollectionCard({
  col,
  onPress,
}: {
  col: WardrobeCollection
  onPress: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: col.id })
  const items = [...(col.wardrobe_collection_items ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map(ci => ci.wardrobe_items).filter(Boolean) as WardrobeItem[]
  const progress = collectionWorthItProgress(items)
  return (
    <button
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}
      {...attributes}
      {...listeners}
      onClick={onPress}
      className="relative aspect-square rounded-2xl overflow-hidden bg-muted border border-border touch-none cursor-grab active:cursor-grabbing"
    >
      <OutfitCollage items={items} />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3">
        <p className="text-white text-xs font-semibold truncate">{col.name}</p>
        <p className="text-white/60 text-xs">{items.length} items</p>
        {progress !== null && (
          <div className="mt-1.5 w-full bg-white/20 rounded-full h-1">
            <div className="bg-white rounded-full h-1 transition-all" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
    </button>
  )
}

export function OutfitCard({
  outfit, items, useCount, lastUsed, onPress,
}: {
  outfit: Outfit
  items: WardrobeItem[]
  useCount: number
  lastUsed: string | null
  onPress: () => void
}) {
  const worn = useCount > 0
  return (
    <button
      onClick={onPress}
      aria-label={outfit.name}
      className="border border-border rounded-xl overflow-hidden flex flex-col min-w-0 text-left bg-card"
    >
      <div className="aspect-square w-full bg-muted border-b border-border relative">
        <OutfitThumbCollage items={items} />
        {worn && (
          <div className="absolute bottom-1.5 right-1.5 bg-foreground text-background rounded-full p-0.5">
            <CheckCircle2 size={13} strokeWidth={2.5} />
          </div>
        )}
      </div>
      <div className="px-3 pt-2.5 pb-3 flex flex-col min-w-0">
        <p className="text-sm font-medium truncate text-foreground">{outfit.name}</p>
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-xs text-muted-foreground truncate">
            {items.length} item{items.length !== 1 ? 's' : ''}{lastUsed ? ` · ${formatDateLabel(lastUsed)}` : ''}
          </span>
          <span className={cn('text-xs font-mono shrink-0', worn ? 'text-foreground font-semibold' : 'text-neutral-400')}>
            {useCount}×
          </span>
        </div>
      </div>
    </button>
  )
}

export function OutfitsClient({ outfits, allItems, wardrobeCollections, logs, lookbooks }: OutfitsClientProps) {
  const [view, setView] = useState<'outfits' | 'wardrobes' | 'lookbook'>('outfits')
  const [lbCreating, setLbCreating] = useState(false)

  // ── Outfit state ──────────────────────────────────────────────────────────
  const [creating, setCreating]             = useState(false)
  const [detail, setDetail]                 = useState<Outfit | null>(null)
  const [name, setName]                     = useState('')
  const [occasion, setOccasion]             = useState('')
  const [selectedIds, setSelectedIds]       = useState<Set<string>>(new Set())
  const [isPending, startTransition]        = useTransition()
  const [error, setError]                   = useState('')
  const [confirmUse, setConfirmUse]         = useState(false)
  const [useDate, setUseDate]               = useState(() => new Date().toISOString().split('T')[0])
  const [editing, setEditing]               = useState(false)
  const [editName, setEditName]             = useState('')
  const [editOccasion, setEditOccasion]     = useState('')
  const [editIds, setEditIds]               = useState<Set<string>>(new Set())
  const [createSearch, setCreateSearch]     = useState('')
  const [editSearch, setEditSearch]         = useState('')
  const [posting, setPosting]               = useState(false)
  const [postCaption, setPostCaption]       = useState('')

  // ── Wardrobe collection state ─────────────────────────────────────────────
  const router = useRouter()
  const [wcCreating, setWcCreating]         = useState(false)
  const [wcDetail, setWcDetail]             = useState<WardrobeCollection | null>(null)
  const [wcEditing, setWcEditing]           = useState(false)
  const [wcName, setWcName]                 = useState('')
  const [wcSelectedIds, setWcSelectedIds]   = useState<Set<string>>(new Set())
  const [wcCreateSearch, setWcCreateSearch] = useState('')
  const [wcEditName, setWcEditName]         = useState('')
  const [wcEditIds, setWcEditIds]           = useState<Set<string>>(new Set())
  const [wcEditSearch, setWcEditSearch]     = useState('')
  const [wcError, setWcError]               = useState('')
  const [wcUseMode, setWcUseMode]           = useState(false)
  const [wcUseIds, setWcUseIds]             = useState<Set<string>>(new Set())
  const [wcUseDate, setWcUseDate]           = useState(() => new Date().toISOString().split('T')[0])
  const [wcUseConfirm, setWcUseConfirm]     = useState(false)
  const [wcCopied, setWcCopied]             = useState(false)

  const [confirmDelete, setConfirmDelete]     = useState(false)
  const [confirmWcDelete, setConfirmWcDelete] = useState(false)

  // ── Reorder state ─────────────────────────────────────────────────────────
  const [detailItemOrder, setDetailItemOrder]     = useState<string[]>([])
  const [wcDetailItemOrder, setWcDetailItemOrder] = useState<string[]>([])
  const [collectionsOrder, setCollectionsOrder]   = useState<string[]>(() => wardrobeCollections.map(c => c.id))

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
  )

  // ── Outfit handlers ───────────────────────────────────────────────────────
  function toggleItem(id: string) {
    setSelectedIds(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  }
  function toggleEditItem(id: string) {
    setEditIds(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  }
  function openEdit() {
    if (!detail) return
    setEditName(detail.name)
    setEditOccasion(detail.occasion ?? '')
    setEditIds(new Set(
      [...(detail.outfit_items ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map(oi => (oi.wardrobe_items as WardrobeItem)?.id).filter(Boolean)
    ))
    setEditSearch('')
    setEditing(true)
  }
  function resetCreate() { setName(''); setOccasion(''); setSelectedIds(new Set()); setError(''); setCreateSearch('') }
  function handleCreate() {
    if (!name.trim()) return setError('Enter an outfit name')
    if (selectedIds.size === 0) return setError('Select at least one item')
    setError('')
    startTransition(async () => {
      const res = await createOutfit(name.trim(), [...selectedIds], occasion || undefined)
      if (res.error) setError(res.error)
      else { resetCreate(); setCreating(false) }
    })
  }
  function handleUpdate() {
    if (!detail || !editName.trim()) return
    startTransition(async () => {
      const res = await updateOutfit(detail.id, editName.trim(), [...editIds], editOccasion || undefined)
      if (!res.error) setEditing(false)
    })
  }
  function handleDelete(id: string) {
    startTransition(async () => { await deleteOutfit(id); setDetail(null) })
  }
  function handleUse(id: string) {
    startTransition(async () => { await useOutfit(id, useDate); setConfirmUse(false) })
  }
  function handlePost() {
    if (!detail) return
    startTransition(async () => {
      await postOutfit(detail.id, postCaption)
      setPosting(false)
      setPostCaption('')
    })
  }

  // ── Wardrobe collection handlers ──────────────────────────────────────────
  function toggleWcItem(id: string) {
    setWcSelectedIds(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  }
  function resetWcCreate() { setWcName(''); setWcSelectedIds(new Set()); setWcError(''); setWcCreateSearch('') }
  function handleWcCreate() {
    if (!wcName.trim()) return setWcError('Enter a collection name')
    if (wcSelectedIds.size === 0) return setWcError('Select at least one item')
    setWcError('')
    startTransition(async () => {
      const res = await createWardrobeCollection(wcName.trim(), [...wcSelectedIds])
      if (res.error) setWcError(res.error)
      else { resetWcCreate(); setWcCreating(false) }
    })
  }
  function toggleWcEditItem(id: string) {
    setWcEditIds(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  }
  function openWcEdit() {
    if (!wcDetail) return
    setWcEditName(wcDetail.name)
    setWcEditIds(new Set(
      [...(wcDetail.wardrobe_collection_items ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map(ci => (ci.wardrobe_items as WardrobeItem)?.id).filter(Boolean)
    ))
    setWcEditSearch('')
    setWcEditing(true)
  }
  function handleWcUpdate() {
    if (!wcDetail || !wcEditName.trim()) return
    startTransition(async () => {
      const res = await updateWardrobeCollection(wcDetail.id, wcEditName.trim(), [...wcEditIds])
      if (!res.error) setWcEditing(false)
    })
  }
  function handleWcDelete(id: string) {
    startTransition(async () => { await deleteWardrobeCollection(id); setWcDetail(null) })
  }
  function toggleWcUseItem(id: string) {
    setWcUseIds(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  }
  function exitWcUseMode() {
    setWcUseMode(false); setWcUseIds(new Set()); setWcUseConfirm(false)
  }
  function handleWcUse() {
    if (wcUseIds.size === 0) return
    startTransition(async () => {
      await useCollectionItems([...wcUseIds], wcUseDate)
      exitWcUseMode()
    })
  }
  function handleCopyWcJSON() {
    if (!wcDetail) return
    navigator.clipboard.writeText(collectionItemsToJSON(wcDetail.name, sortedWcDetailItems)).then(() => {
      setWcCopied(true)
      setTimeout(() => setWcCopied(false), 1500)
    })
  }

  function handleOutfitDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id || !detail) return
    const oldIndex = detailItemOrder.indexOf(active.id as string)
    const newIndex = detailItemOrder.indexOf(over.id as string)
    const newOrder = arrayMove(detailItemOrder, oldIndex, newIndex)
    setDetailItemOrder(newOrder)
    startTransition(async () => { await reorderOutfitItems(detail.id, newOrder) })
  }

  function handleWcDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id || !wcDetail) return
    const oldIndex = wcDetailItemOrder.indexOf(active.id as string)
    const newIndex = wcDetailItemOrder.indexOf(over.id as string)
    const newOrder = arrayMove(wcDetailItemOrder, oldIndex, newIndex)
    setWcDetailItemOrder(newOrder)
    startTransition(async () => { await reorderCollectionItems(wcDetail.id, newOrder) })
  }

  function handleCollectionsDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = collectionsOrder.indexOf(active.id as string)
    const newIndex = collectionsOrder.indexOf(over.id as string)
    const newOrder = arrayMove(collectionsOrder, oldIndex, newIndex)
    setCollectionsOrder(newOrder)
    startTransition(async () => { await reorderCollections(newOrder) })
  }

  const detailItemsById = Object.fromEntries(
    (detail?.outfit_items?.map(oi => [oi.item_id, oi.wardrobe_items]) ?? [])
  )
  const sortedDetailItems = detailItemOrder.map(id => detailItemsById[id]).filter(Boolean) as WardrobeItem[]

  const wcDetailItemsById = Object.fromEntries(
    (wcDetail?.wardrobe_collection_items?.map(ci => [ci.item_id, ci.wardrobe_items]) ?? [])
  )
  const sortedWcDetailItems = wcDetailItemOrder.map(id => wcDetailItemsById[id]).filter(Boolean) as WardrobeItem[]

  const collectionsById = Object.fromEntries(wardrobeCollections.map(c => [c.id, c]))
  const sortedCollections = collectionsOrder.map(id => collectionsById[id]).filter(Boolean) as WardrobeCollection[]

  const detailItems = detail?.outfit_items?.map(oi => oi.wardrobe_items).filter(Boolean) ?? []
  const wcDetailItems = wcDetail?.wardrobe_collection_items?.map(ci => ci.wardrobe_items).filter(Boolean) ?? []

  const logsByOutfit = new Map<string, OutfitLog[]>()
  for (const log of logs) {
    if (!log.outfit_id) continue
    logsByOutfit.set(log.outfit_id, [...(logsByOutfit.get(log.outfit_id) ?? []), log])
  }

  const detailLogs = detail ? [...(logsByOutfit.get(detail.id) ?? [])].sort((a, b) => b.date.localeCompare(a.date)) : []

  return (
    <div className="h-dvh overflow-y-auto bg-background pb-24">
      <div
        className="bg-neutral-950 rounded-b-[28px] px-3 pb-[46px] flex flex-col"
        style={{ paddingTop: 'calc(16px + env(safe-area-inset-top, 0px))' }}
      >
        <div className="h-9 flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <Link
              href="/fashion"
              aria-label="Back to Interestory"
              className="w-9 h-9 rounded-full bg-neutral-800 flex items-center justify-center text-neutral-200 shrink-0"
            >
              <ChevronLeft size={16} strokeWidth={2} />
            </Link>
            <span className="text-xl font-semibold tracking-tight text-[#EEF040]">ofit</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => view === 'outfits' ? setCreating(true) : view === 'wardrobes' ? setWcCreating(true) : setLbCreating(true)}
              title="Add"
              aria-label={view === 'outfits' ? 'Tambah outfit' : view === 'wardrobes' ? 'Tambah koleksi' : 'Tambah lookbook'}
              className="w-9 h-9 rounded-full bg-[#EEF040] text-neutral-950 flex items-center justify-center shrink-0"
            >
              <Plus size={16} strokeWidth={2} />
            </button>
            <UserAvatarMenu buttonClassName="relative w-9 h-9 rounded-full bg-neutral-800 border-2 border-neutral-700 flex items-center justify-center overflow-hidden flex-shrink-0" />
          </div>
        </div>

        <div className="pt-7 px-2 flex flex-col gap-2">
          <p className="text-sm font-medium uppercase tracking-[1.5px] text-neutral-400">
            {view === 'outfits' ? `${outfits.length} saved` : view === 'wardrobes' ? `${wardrobeCollections.length} collections` : `${lookbooks.length} lookbooks`}
          </p>
          <h1 className="text-[30px] leading-[30px] tracking-[-1px] font-semibold text-neutral-50">Outfits</h1>
        </div>
      </div>

      <div
        className="-mt-[22px] mx-4 relative h-11 p-1 rounded-full bg-neutral-800 grid grid-cols-3 gap-1 shadow-[0_10px_15px_-3px_rgba(0,0,0,0.1),0_4px_6px_-4px_rgba(0,0,0,0.1)]"
      >
        <button
          onClick={() => setView('outfits')}
          className={cn('rounded-full text-sm font-semibold whitespace-nowrap transition-colors', view === 'outfits' ? 'bg-[#EEF040] text-neutral-950' : 'text-neutral-400')}
        >
          Outfits
        </button>
        <button
          onClick={() => setView('wardrobes')}
          className={cn('rounded-full text-xs font-semibold whitespace-nowrap transition-colors', view === 'wardrobes' ? 'bg-[#EEF040] text-neutral-950' : 'text-neutral-400')}
        >
          Collection
        </button>
        <button
          onClick={() => setView('lookbook')}
          className={cn('rounded-full text-sm font-semibold whitespace-nowrap transition-colors', view === 'lookbook' ? 'bg-[#EEF040] text-neutral-950' : 'text-neutral-400')}
        >
          Lookbook
        </button>
      </div>

      {/* ── Outfits view ─────────────────────────────────────────────────── */}
      {view === 'outfits' && (
        outfits.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-32 text-center px-6">
            <div className="w-12 h-12 mb-4 rounded-xl bg-muted" />
            <p className="text-foreground font-semibold mb-1">No outfits yet</p>
            <p className="text-muted-foreground text-sm">Tap + to create your first outfit</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 px-5 pt-7 pb-28">
            {outfits.map(outfit => {
              const items = [...(outfit.outfit_items ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map(oi => oi.wardrobe_items).filter(Boolean) as WardrobeItem[]
              const outfitLogs = logsByOutfit.get(outfit.id) ?? []
              const lastUsed = outfitLogs.length > 0 ? [...outfitLogs].sort((a, b) => b.date.localeCompare(a.date))[0].date : null
              return (
                <OutfitCard
                  key={outfit.id}
                  outfit={outfit}
                  items={items}
                  useCount={outfitLogs.length}
                  lastUsed={lastUsed}
                  onPress={() => {
                    setDetail(outfit)
                    setDetailItemOrder(
                      [...(outfit.outfit_items ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map(oi => oi.item_id)
                    )
                  }}
                />
              )
            })}
          </div>
        )
      )}

      {/* ── Collections view ─────────────────────────────────────────────── */}
      {view === 'wardrobes' && (
        wardrobeCollections.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-32 text-center px-6">
            <div className="text-5xl mb-4">🗂️</div>
            <p className="text-foreground font-semibold mb-1">No wardrobe collections yet</p>
            <p className="text-muted-foreground text-sm">Tap + to create your first collection</p>
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleCollectionsDragEnd}>
            <SortableContext items={collectionsOrder} strategy={rectSortingStrategy}>
              <div className="grid grid-cols-2 gap-3 px-4 pt-5 pb-28">
                {sortedCollections.map(col => (
                  <SortableCollectionCard
                    key={col.id}
                    col={col}
                    onPress={() => {
                      setWcDetail(col)
                      setWcDetailItemOrder(
                        [...(col.wardrobe_collection_items ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map(ci => ci.item_id)
                      )
                    }}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )
      )}

      {/* ── Lookbook view ────────────────────────────────────────────────── */}
      {view === 'lookbook' && (
        <LookbookTab
          lookbooks={lookbooks}
          outfits={outfits}
          creating={lbCreating}
          onCreateClose={() => setLbCreating(false)}
        />
      )}

      <BottomNav />

      {/* ── Create Outfit modal ───────────────────────────────────────────── */}
      {creating && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end" {...backdropDismiss(() => { setCreating(false); resetCreate() })}>
          <div className="w-full bg-background rounded-t-3xl max-h-[92vh] flex flex-col border-t border-border"
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-border rounded-full mx-auto mt-3 mb-1 flex-shrink-0" />
            <div className="flex items-center justify-between px-5 py-3 border-b border-border flex-shrink-0">
              <h2 className="text-foreground font-bold text-base">New Outfit</h2>
              <button onClick={() => { setCreating(false); resetCreate() }} aria-label="Tutup" className="text-muted-foreground hover:text-foreground transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="p-5 space-y-5 overflow-y-auto flex-1">
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Outfit name"
                className="w-full bg-muted border border-border rounded-xl px-4 py-3 text-foreground placeholder:text-muted-foreground text-base outline-none focus:border-primary transition-colors" />
              <div className="flex gap-2 flex-wrap">
                {OCCASIONS.map(o => (
                  <button type="button" key={o.value} onClick={() => setOccasion(occasion === o.value ? '' : o.value)}
                    className={`px-3 py-2 rounded-full text-xs font-medium transition-all ${
                      occasion === o.value ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground border border-border'
                    }`}>{o.label}</button>
                ))}
              </div>
              <ItemPicker allItems={allItems} selectedIds={selectedIds} onToggle={toggleItem} search={createSearch} onSearchChange={setCreateSearch} />
              {error && <p className="text-destructive text-xs font-medium">{error}</p>}
            </div>
            <div className="px-5 pb-8 pt-3 border-t border-border flex-shrink-0">
              <button onClick={handleCreate} disabled={isPending}
                className="w-full bg-primary text-primary-foreground font-semibold py-3.5 rounded-xl text-sm disabled:opacity-40 hover:opacity-90 transition-opacity">
                {isPending ? 'Saving...' : 'Save Outfit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Create Wardrobe Collection modal ──────────────────────────────── */}
      {wcCreating && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end" {...backdropDismiss(() => { setWcCreating(false); resetWcCreate() })}>
          <div className="w-full bg-background rounded-t-3xl max-h-[92vh] flex flex-col border-t border-border"
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-border rounded-full mx-auto mt-3 mb-1 flex-shrink-0" />
            <div className="flex items-center justify-between px-5 py-3 border-b border-border flex-shrink-0">
              <h2 className="text-foreground font-bold text-base">New Wardrobe</h2>
              <button onClick={() => { setWcCreating(false); resetWcCreate() }} aria-label="Tutup" className="text-muted-foreground hover:text-foreground transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="p-5 space-y-5 overflow-y-auto flex-1">
              <input value={wcName} onChange={e => setWcName(e.target.value)} placeholder="Collection name"
                className="w-full bg-muted border border-border rounded-xl px-4 py-3 text-foreground placeholder:text-muted-foreground text-base outline-none focus:border-primary transition-colors" />
              <ItemPicker allItems={allItems} selectedIds={wcSelectedIds} onToggle={toggleWcItem} search={wcCreateSearch} onSearchChange={setWcCreateSearch} />
              {wcError && <p className="text-destructive text-xs font-medium">{wcError}</p>}
            </div>
            <div className="px-5 pb-8 pt-3 border-t border-border flex-shrink-0">
              <button onClick={handleWcCreate} disabled={isPending}
                className="w-full bg-primary text-primary-foreground font-semibold py-3.5 rounded-xl text-sm disabled:opacity-40 hover:opacity-90 transition-opacity">
                {isPending ? 'Saving...' : 'Save Collection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Outfit detail modal ───────────────────────────────────────────── */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-black/70" {...backdropDismiss(() => { setDetail(null); setConfirmUse(false); setConfirmDelete(false) })}>
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] bg-background rounded-t-3xl max-h-[88vh] overflow-y-auto border-t border-border"
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-border rounded-full mx-auto mt-3" />
            <div className="absolute top-4 right-4 flex items-center gap-2">
              <button onClick={openEdit} aria-label="Edit outfit" className="text-muted-foreground hover:text-foreground transition-colors">
                <Pencil size={17} />
              </button>
              <button onClick={() => { setDetail(null); setConfirmUse(false); setConfirmDelete(false) }} aria-label="Tutup" className="text-muted-foreground hover:text-foreground transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <h2 className="text-foreground font-bold text-xl">{detail.name}</h2>
                {detail.occasion && <p className="text-muted-foreground text-sm capitalize mt-0.5">{detail.occasion}</p>}
              </div>
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleOutfitDragEnd}>
                <SortableContext items={detailItemOrder} strategy={rectSortingStrategy}>
                  <div className="grid grid-cols-3 gap-2">
                    {sortedDetailItems.map(item => (
                      <SortableDetailItem key={item.id} item={item} />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
              {detailLogs.length > 0 && (
                <div className="bg-muted rounded-xl px-4 py-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-foreground">
                      <CalendarDays size={13} strokeWidth={2.5} />
                      <span className="text-xs font-bold uppercase tracking-wider">Riwayat Pakai</span>
                    </div>
                    <span className="text-xs font-semibold text-foreground">{detailLogs.length}×</span>
                  </div>
                  <div className="space-y-1">
                    {detailLogs.map(log => (
                      <p key={log.id} className="text-xs text-muted-foreground">{formatDateLabel(log.date)}</p>
                    ))}
                  </div>
                </div>
              )}
              <button onClick={() => setPosting(true)} disabled={isPending}
                className="w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground font-semibold py-3.5 rounded-xl text-sm disabled:opacity-40 hover:opacity-90 transition-opacity">
                <Share2 size={15} />
                Post to Activity
              </button>
              {!confirmUse ? (
                <button onClick={() => setConfirmUse(true)} disabled={isPending}
                  className="w-full flex items-center justify-center gap-2 bg-foreground text-background font-semibold py-3.5 rounded-xl text-sm disabled:opacity-40">
                  <Shirt size={15} />
                  Use This Outfit
                </button>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="use-date" className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block mb-1.5">Tanggal pakai</label>
                    <input id="use-date" type="date" value={useDate} onChange={e => setUseDate(e.target.value)}
                      className="w-full bg-muted rounded-xl px-3 py-2.5 text-sm text-foreground outline-none focus:ring-1 focus:ring-foreground/20" />
                  </div>
                  <p className="text-sm text-center text-muted-foreground">
                    +1 worn untuk semua {sortedDetailItems.length} item. Lanjut?
                  </p>
                  <div className="flex gap-2">
                    <button onClick={() => setConfirmUse(false)} disabled={isPending}
                      className="flex-1 bg-muted text-muted-foreground font-semibold py-3 rounded-xl text-sm">Batal</button>
                    <button onClick={() => handleUse(detail.id)} disabled={isPending}
                      className="flex-1 bg-foreground text-background font-semibold py-3 rounded-xl text-sm disabled:opacity-40">
                      {isPending ? 'Saving...' : 'Ya, Pakai'}
                    </button>
                  </div>
                </div>
              )}
              {!confirmDelete ? (
                <button onClick={() => setConfirmDelete(true)} disabled={isPending}
                  className="w-full flex items-center justify-center gap-2 bg-destructive/10 text-destructive border border-destructive/20 py-3 rounded-xl text-sm disabled:opacity-40">
                  <Trash2 size={15} />
                  Delete Outfit
                </button>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm text-center text-muted-foreground">Yakin hapus outfit ini?</p>
                  <div className="flex gap-2">
                    <button onClick={() => setConfirmDelete(false)} disabled={isPending}
                      className="flex-1 bg-muted text-muted-foreground font-semibold py-3 rounded-xl text-sm">Batal</button>
                    <button onClick={() => handleDelete(detail.id)} disabled={isPending}
                      className="flex-1 bg-destructive text-destructive-foreground font-semibold py-3 rounded-xl text-sm disabled:opacity-40">
                      {isPending ? 'Menghapus...' : 'Hapus'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Wardrobe Collection detail modal ──────────────────────────────── */}
      {wcDetail && !wcEditing && (
        <div className="fixed inset-0 z-50 bg-black/70" {...backdropDismiss(() => { setWcDetail(null); exitWcUseMode(); setConfirmWcDelete(false) })}>
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] bg-background rounded-t-3xl max-h-[88vh] overflow-y-auto border-t border-border"
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-border rounded-full mx-auto mt-3" />
            <div className="absolute top-4 right-4 flex items-center gap-2">
              {!wcUseMode && (
                <>
                  <button onClick={openWcEdit} aria-label="Edit koleksi" className="text-muted-foreground hover:text-foreground transition-colors">
                    <Pencil size={17} />
                  </button>
                  <button onClick={handleCopyWcJSON} aria-label="Copy items as JSON" className="text-muted-foreground hover:text-foreground transition-colors">
                    {wcCopied ? <Check size={17} className="text-primary" /> : <Copy size={17} />}
                  </button>
                  <button onClick={() => router.push(`/outfits/collection/${wcDetail.id}`)} aria-label="Lihat detail koleksi" className="text-muted-foreground hover:text-foreground transition-colors">
                    <ExternalLink size={17} />
                  </button>
                </>
              )}
              <button onClick={() => { setWcDetail(null); exitWcUseMode(); setConfirmWcDelete(false) }} aria-label="Tutup" className="text-muted-foreground hover:text-foreground transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Collection (Wardrobe)</p>
                <h2 className="text-foreground font-bold text-xl">{wcDetail.name}</h2>
                <p className="text-muted-foreground text-sm mt-0.5">{sortedWcDetailItems.length} items</p>
              </div>

              {/* Worth it bar in detail */}
              {(() => {
                const progress = collectionWorthItProgress(sortedWcDetailItems)
                if (progress === null) return null
                return (
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Worth It Progress</p>
                      <p className="text-[10px] font-bold text-muted-foreground">{Math.round(progress)}%</p>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div className="bg-primary rounded-full h-2 transition-all" style={{ width: `${progress}%` }} />
                    </div>
                  </div>
                )
              })()}

              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleWcDragEnd}>
                <SortableContext items={wcDetailItemOrder} strategy={rectSortingStrategy}>
                  <div className="grid grid-cols-3 gap-2">
                    {sortedWcDetailItems.map(item => (
                      <SortableCollectionDetailItem
                        key={item.id}
                        item={item}
                        wcUseMode={wcUseMode}
                        isSelected={wcUseIds.has(item.id)}
                        onToggle={() => toggleWcUseItem(item.id)}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>

              {wcUseMode ? (
                <div className="space-y-3">
                  {wcUseConfirm ? (
                    <>
                      <div>
                        <label htmlFor="wc-use-date" className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block mb-1.5">Tanggal pakai</label>
                        <input id="wc-use-date" type="date" value={wcUseDate} onChange={e => setWcUseDate(e.target.value)}
                          className="w-full bg-muted rounded-xl px-3 py-2.5 text-sm text-foreground outline-none focus:ring-1 focus:ring-foreground/20" />
                      </div>
                      <p className="text-sm text-center text-muted-foreground">
                        +1 worn untuk {wcUseIds.size} item. Lanjut?
                      </p>
                      <div className="flex gap-2">
                        <button onClick={() => setWcUseConfirm(false)} disabled={isPending}
                          className="flex-1 bg-muted text-muted-foreground font-semibold py-3 rounded-xl text-sm">Batal</button>
                        <button onClick={handleWcUse} disabled={isPending || wcUseIds.size === 0}
                          className="flex-1 bg-foreground text-background font-semibold py-3 rounded-xl text-sm disabled:opacity-40">
                          {isPending ? 'Saving...' : 'Ya, Pakai'}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex gap-2">
                      <button onClick={exitWcUseMode} disabled={isPending}
                        className="flex-1 bg-muted text-muted-foreground font-semibold py-3 rounded-xl text-sm">Batal</button>
                      <button onClick={() => setWcUseConfirm(true)} disabled={wcUseIds.size === 0}
                        className="flex-1 bg-foreground text-background font-semibold py-3 rounded-xl text-sm disabled:opacity-40">
                        Pakai ({wcUseIds.size})
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button onClick={() => setWcUseMode(true)} disabled={isPending}
                  className="w-full flex items-center justify-center gap-2 bg-foreground text-background font-semibold py-3.5 rounded-xl text-sm disabled:opacity-40">
                  <Shirt size={15} />
                  Use Items
                </button>
              )}

              {!wcUseMode && (
                !confirmWcDelete ? (
                  <button onClick={() => setConfirmWcDelete(true)} disabled={isPending}
                    className="w-full flex items-center justify-center gap-2 bg-destructive/10 text-destructive border border-destructive/20 py-3 rounded-xl text-sm disabled:opacity-40">
                    <Trash2 size={15} />
                    Delete Collection
                  </button>
                ) : (
                  <div className="space-y-2">
                    <p className="text-sm text-center text-muted-foreground">Yakin hapus koleksi ini?</p>
                    <div className="flex gap-2">
                      <button onClick={() => setConfirmWcDelete(false)} disabled={isPending}
                        className="flex-1 bg-muted text-muted-foreground font-semibold py-3 rounded-xl text-sm">Batal</button>
                      <button onClick={() => handleWcDelete(wcDetail.id)} disabled={isPending}
                        className="flex-1 bg-destructive text-destructive-foreground font-semibold py-3 rounded-xl text-sm disabled:opacity-40">
                        {isPending ? 'Menghapus...' : 'Hapus'}
                      </button>
                    </div>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Post Outfit sheet ─────────────────────────────────────────────── */}
      {posting && detail && (
        <div className="fixed inset-0 z-[60] bg-black/70 flex items-end" {...backdropDismiss(() => { setPosting(false); setPostCaption('') })}>
          <div className="w-full bg-background rounded-t-3xl max-h-[80vh] flex flex-col border-t border-border"
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-border rounded-full mx-auto mt-3 mb-1 flex-shrink-0" />
            <div className="flex items-center justify-between px-5 py-3 border-b border-border flex-shrink-0">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Outfit</p>
                <h2 className="text-foreground font-bold text-base leading-tight">{detail.name}</h2>
              </div>
              <button onClick={() => { setPosting(false); setPostCaption('') }} aria-label="Tutup" className="text-muted-foreground hover:text-foreground transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 p-5 space-y-4">
              <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
                {sortedDetailItems.map((item, i) => (
                  <div key={i} className="w-20 h-20 flex-shrink-0 rounded-xl overflow-hidden border border-border relative">
                    <Image src={item.image_url} alt={item.name} fill className="object-cover" sizes="80px" />
                  </div>
                ))}
              </div>
              <textarea value={postCaption} onChange={e => setPostCaption(e.target.value)}
                placeholder="Add a caption... (optional)" rows={3}
                className="w-full bg-muted border border-border rounded-xl px-4 py-3 text-foreground placeholder:text-muted-foreground text-sm outline-none focus:border-primary transition-colors resize-none" />
            </div>
            <div className="px-5 pb-8 pt-3 border-t border-border flex-shrink-0">
              <button onClick={handlePost} disabled={isPending}
                className="w-full bg-primary text-primary-foreground font-semibold py-3.5 rounded-xl text-sm disabled:opacity-40 hover:opacity-90 transition-opacity">
                {isPending ? 'Posting...' : 'Post'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit Outfit modal ─────────────────────────────────────────────── */}
      {editing && detail && (
        <div className="fixed inset-0 z-[60] bg-black/70 flex items-end" {...backdropDismiss(() => setEditing(false))}>
          <div className="w-full bg-background rounded-t-3xl max-h-[92vh] flex flex-col border-t border-border"
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-border rounded-full mx-auto mt-3 mb-1 flex-shrink-0" />
            <div className="flex items-center justify-between px-5 py-3 border-b border-border flex-shrink-0">
              <h2 className="text-foreground font-bold text-base">Edit Outfit</h2>
              <button onClick={() => setEditing(false)} aria-label="Tutup" className="text-muted-foreground hover:text-foreground transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="p-5 space-y-5 overflow-y-auto flex-1">
              <input value={editName} onChange={e => setEditName(e.target.value)} placeholder="Outfit name"
                className="w-full bg-muted border border-border rounded-xl px-4 py-3 text-foreground placeholder:text-muted-foreground text-base outline-none focus:border-primary transition-colors" />
              <div className="flex gap-2 flex-wrap">
                {OCCASIONS.map(o => (
                  <button type="button" key={o.value} onClick={() => setEditOccasion(editOccasion === o.value ? '' : o.value)}
                    className={`px-3 py-2 rounded-full text-xs font-medium transition-all ${
                      editOccasion === o.value ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground border border-border'
                    }`}>{o.label}</button>
                ))}
              </div>
              <ItemPicker allItems={allItems} selectedIds={editIds} onToggle={toggleEditItem} search={editSearch} onSearchChange={setEditSearch} />
            </div>
            <div className="px-5 pb-8 pt-3 border-t border-border flex-shrink-0">
              <button onClick={handleUpdate} disabled={isPending}
                className="w-full bg-primary text-primary-foreground font-semibold py-3.5 rounded-xl text-sm disabled:opacity-40 hover:opacity-90 transition-opacity">
                {isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit Wardrobe Collection modal ────────────────────────────────── */}
      {wcEditing && wcDetail && (
        <div className="fixed inset-0 z-[60] bg-black/70 flex items-end" {...backdropDismiss(() => setWcEditing(false))}>
          <div className="w-full bg-background rounded-t-3xl max-h-[92vh] flex flex-col border-t border-border"
            onClick={e => e.stopPropagation()}>
            <div className="w-10 h-1 bg-border rounded-full mx-auto mt-3 mb-1 flex-shrink-0" />
            <div className="flex items-center justify-between px-5 py-3 border-b border-border flex-shrink-0">
              <h2 className="text-foreground font-bold text-base">Edit Wardrobe</h2>
              <button onClick={() => setWcEditing(false)} aria-label="Tutup" className="text-muted-foreground hover:text-foreground transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="p-5 space-y-5 overflow-y-auto flex-1">
              <input value={wcEditName} onChange={e => setWcEditName(e.target.value)} placeholder="Collection name"
                className="w-full bg-muted border border-border rounded-xl px-4 py-3 text-foreground placeholder:text-muted-foreground text-base outline-none focus:border-primary transition-colors" />
              <ItemPicker allItems={allItems} selectedIds={wcEditIds} onToggle={toggleWcEditItem} search={wcEditSearch} onSearchChange={setWcEditSearch} />
            </div>
            <div className="px-5 pb-8 pt-3 border-t border-border flex-shrink-0">
              <button onClick={handleWcUpdate} disabled={isPending}
                className="w-full bg-primary text-primary-foreground font-semibold py-3.5 rounded-xl text-sm disabled:opacity-40 hover:opacity-90 transition-opacity">
                {isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
