// Enrol a subject from one photo in five steps: photo → detect → learn → profile → armed.
// Also used to save an armed quick-scan photo as a subject (starts at the profile step).

import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { api, media } from '../../api/client'
import type { PhotoAnalysis, Subject } from '../../api/types'
import mark from '../../assets/spyder-mark.png'
import { PhotoDropZone } from '../../components/PhotoDropZone'
import { Button, PageHeader } from '../../components/ui'
import { cn } from '../../lib/cn'
import { formatPercent } from '../../lib/format'
import { useStore } from '../../state/context'
import { onlineSources } from '../../state/selectors'

const STEPS = ['PHOTO', 'DETECT', 'LEARN', 'PROFILE', 'ARMED'] as const
type Step = 1 | 2 | 3 | 4 | 5

interface ProfileForm {
  name: string
  alias: string
  notes: string
  tags: string
}

const EMPTY_FORM: ProfileForm = { name: '', alias: '', notes: 'Consenting volunteer for evaluation.', tags: '' }

export function AddSubjectPage() {
  // Re-mount on every navigation to /add so the flow always starts fresh.
  const location = useLocation()
  const fromQuickScan = Boolean((location.state as { fromQuickScan?: boolean } | null)?.fromQuickScan)
  return <EnrolFlow key={location.key} fromQuickScan={fromQuickScan} />
}

function EnrolFlow({ fromQuickScan }: { fromQuickScan: boolean }) {
  const { state, actions } = useStore()
  const navigate = useNavigate()
  const quickId = fromQuickScan ? state.quickScan.id : null
  const [step, setStep] = useState<Step>(quickId ? 4 : 1)
  const [file, setFile] = useState<File | null>(null)
  const [analysis, setAnalysis] = useState<PhotoAnalysis | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [busy, setBusy] = useState(false)
  const [armed, setArmed] = useState<Subject | null>(null)
  const photoUrl = useMemo(() => (file ? URL.createObjectURL(file) : quickId ? media.quickScanPhoto(quickId) : null), [file, quickId])

  const choosePhoto = async (chosen: File) => {
    setBusy(true)
    try {
      const result = await api.analyzePhoto(chosen)
      if (result.faces.length === 0) {
        actions.toast('No face found in that photo. Try a clear, front-facing one.')
        return
      }
      setFile(chosen)
      setAnalysis(result)
      setStep(2)
    } catch (error) {
      actions.toast(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  const arm = async () => {
    if (!form.name.trim()) {
      actions.toast('Enter a name for the subject')
      return
    }
    setBusy(true)
    try {
      const subject = quickId ? await actions.quickScan.save(form) : await actions.enrol(file as File, form)
      setArmed(subject)
      setStep(5)
    } catch {
      // the store already showed the error
    } finally {
      setBusy(false)
    }
  }

  const next = () => (step === 4 ? void arm() : setStep((s) => Math.min(5, s + 1) as Step))
  const back = () => setStep((s) => Math.max(quickId ? 4 : 1, s - 1) as Step)

  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-[22px] p-6">
      <PageHeader label="ADD SUBJECT" title={quickId ? 'SAVE QUICK-SCAN PHOTO' : 'ENROL FROM ONE PHOTO'} />

      <ol className="grid grid-cols-5 gap-1.5">
        {STEPS.map((label, i) => {
          const n = i + 1
          const current = n === step
          return (
            <li key={label} className="flex flex-col gap-2" aria-current={current ? 'step' : undefined}>
              <div className={cn('h-[3px]', n <= step ? 'bg-signal' : 'bg-graphite-700', current && 'shadow-[0_0_10px_#FA0A1A]')} />
              <div
                className={cn(
                  'flex gap-2 font-mono text-[11px] tracking-[.08em]',
                  current ? 'text-silver' : n < step ? 'text-silver-muted' : 'text-graphite-600',
                )}
              >
                <span>0{n}</span>
                <span>{label}</span>
              </div>
            </li>
          )
        })}
      </ol>

      <div className="relative min-h-[440px] cut-16 border border-graphite-700 bg-graphite-900/75 p-6">
        {step === 1 && <PhotoStep busy={busy} onPhoto={(f) => void choosePhoto(f)} />}
        {step === 2 && analysis && photoUrl && (
          <DetectStep analysis={analysis} photoUrl={photoUrl} minQuality={state.system?.quality_gate ?? 0} />
        )}
        {step === 3 && photoUrl && <LearnStep photoUrl={photoUrl} />}
        {step === 4 && <ProfileStep form={form} onChange={setForm} operator={state.operator ?? '—'} />}
        {step === 5 && armed && (
          <ArmedStep
            subject={armed}
            cameras={onlineSources(state).map((s) => s.id)}
            onCommand={() => navigate('/')}
            onSearch={() => {
              actions.search.selectTemplate(armed.id)
              actions.search.reset()
              navigate('/search')
            }}
          />
        )}
      </div>

      {step < 5 && step > 1 && (
        <div className="flex justify-between">
          <Button className="h-10 px-[18px]" disabled={busy || step === (quickId ? 4 : 1)} onClick={back}>
            ← BACK
          </Button>
          <Button variant="primary" className="h-10 px-[22px]" disabled={busy} onClick={next}>
            {step === 4 ? (busy ? 'ARMING…' : 'ARM SUBJECT') : 'NEXT →'}
          </Button>
        </div>
      )}
    </div>
  )
}

function PhotoStep({ busy, onPhoto }: { busy: boolean; onPhoto: (file: File) => void }) {
  return (
    <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-stretch gap-6">
      <PhotoDropZone
        title={busy ? 'FINDING FACE…' : 'DROP ONE PHOTO'}
        hint="Front-facing, one person, face at least 120 px wide · or click to browse"
        onPhoto={onPhoto}
        className="min-h-[360px]"
        icon={
          <span className="flex h-14 w-14 items-center justify-center rounded-full border border-signal text-2xl text-signal shadow-[0_0_16px_rgba(250,10,26,.35)]">
            +
          </span>
        }
      />
      <div className="flex flex-col gap-3.5">
        <p className="text-[13px] leading-relaxed">
          SPYDER needs <b>just one photo</b>. It generates variations of the face internally, so extra
          photos are optional.
        </p>
        <div className="flex flex-col gap-[3px] border border-graphite-600 p-3">
          <span className="text-[13px]">Add more photos</span>
          <span className="font-mono text-[10px] tracking-[.1em] text-candidate">EXPERIMENTAL · CLI ONLY</span>
          <code className="mt-1 font-mono text-[11px] text-silver-muted">spyderweb enrol a.jpg b.jpg --name …</code>
        </div>
        <p className="mt-auto font-mono text-[11px] leading-relaxed text-silver-muted">
          Only enrol consenting volunteers for this evaluation. Photos stay on this device.
        </p>
      </div>
    </div>
  )
}

const QUALITY_ROWS: [keyof PhotoAnalysis['faces'][number]['breakdown'], string][] = [
  ['detection', 'DETECTION'],
  ['face_size', 'FACE SIZE'],
  ['sharpness', 'SHARPNESS'],
]

function DetectStep({
  analysis,
  photoUrl,
  minQuality,
}: {
  analysis: PhotoAnalysis
  photoUrl: string
  minQuality: number
}) {
  const face = analysis.faces[0]
  const [x1, y1, x2, y2] = face.bbox
  const good = face.quality >= Math.max(minQuality, 0.5)

  return (
    <div className="grid grid-cols-[340px_minmax(0,1fr)] items-start gap-7">
      <div
        className="relative w-full overflow-hidden border border-graphite-600 bg-hatch"
        style={{ aspectRatio: `${analysis.width} / ${analysis.height}` }}
      >
        <img src={photoUrl} alt="Reference" className="absolute inset-0 h-full w-full" />
        <div
          className="absolute animate-reticle border-[1.5px] border-signal shadow-[0_0_14px_rgba(250,10,26,.45)]"
          style={{ left: `${x1 * 100}%`, top: `${y1 * 100}%`, width: `${(x2 - x1) * 100}%`, height: `${(y2 - y1) * 100}%` }}
        >
          <span className="absolute bottom-full -left-px bg-signal px-[5px] py-px font-mono text-[9px] text-lens">FACE 1</span>
        </div>
        {face.landmarks.map(([x, y]) => (
          <span
            key={`${x}-${y}`}
            className="absolute -mt-[3px] -ml-[3px] h-1.5 w-1.5 rounded-full bg-lens shadow-[0_0_6px_#FA0A1A]"
            style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
          />
        ))}
      </div>
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-display text-base tracking-[.08em]">
            {analysis.faces.length} FACE{analysis.faces.length > 1 ? 'S' : ''} FOUND
          </span>
          <span
            className={cn(
              'border px-[9px] py-[3px] font-mono text-[11px]',
              good ? 'border-confirmed text-confirmed' : 'border-candidate text-candidate',
            )}
          >
            {good ? '✓' : '⚠'} QUALITY {formatPercent(face.quality)} · {good ? 'GOOD' : 'POOR PHOTO'}
          </span>
        </div>
        {analysis.faces.length > 1 && (
          <p className="text-xs text-candidate">More than one face: the largest (outlined) will be used.</p>
        )}
        {QUALITY_ROWS.map(([key, label]) => {
          const value = face.breakdown[key]
          return (
            <div key={key} className="grid grid-cols-[110px_minmax(0,1fr)_44px] items-center gap-3 font-mono text-[11px]">
              <span className="text-silver-muted">{label}</span>
              <div className="h-1 bg-graphite-700">
                <div className={cn('h-full', value >= 0.5 ? 'bg-confirmed' : 'bg-candidate')} style={{ width: `${value * 100}%` }} />
              </div>
              <span className="text-right">{formatPercent(value)}</span>
            </div>
          )
        })}
        <div className="border border-graphite-600 px-3 py-2.5 text-xs leading-normal text-silver-muted">
          A poor reference photo makes every later match less reliable. If quality is low, use a
          sharper, front-facing photo with the face at least 120 px wide.
        </div>
      </div>
    </div>
  )
}

const VARIANTS = [
  { label: 'ORIGINAL', dx: 0, rotate: 0, filter: 'grayscale(1)', scale: 1 },
  { label: 'TILTED', dx: -160, rotate: -14, filter: 'grayscale(1)', scale: 1 },
  { label: 'DARKER', dx: -80, rotate: 6, filter: 'grayscale(1) brightness(.45)', scale: 1 },
  { label: 'BLURRIER', dx: 80, rotate: -6, filter: 'grayscale(1) blur(2px)', scale: 1 },
  { label: 'SMALLER', dx: 160, rotate: 14, filter: 'grayscale(1)', scale: 0.7 },
]

type FanPhase = 'stacked' | 'fanned' | 'merged'

/** The photo fans out into variations that merge into one point at the spider's lens. */
function LearnStep({ photoUrl }: { photoUrl: string }) {
  const reduceMotion = useReducedMotion()
  const [phase, setPhase] = useState<FanPhase>(reduceMotion ? 'merged' : 'stacked')

  useEffect(() => {
    if (reduceMotion) return
    const timers = [setTimeout(() => setPhase('fanned'), 150), setTimeout(() => setPhase('merged'), 1900)]
    return () => timers.forEach(clearTimeout)
  }, [reduceMotion])

  const caption = {
    stacked: 'Preparing variations…',
    fanned: '1 photo → 5 variations: tilted, darker, blurrier, smaller',
    merged: '5 variations merged into 1 face signature · learned from one photo',
  }[phase]

  return (
    <div className="relative flex h-[400px] items-center justify-center overflow-hidden">
      <img
        src={mark}
        alt=""
        className="absolute top-1/2 left-1/2 h-[260px] w-[260px] -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_0_24px_rgba(250,10,26,.4)] transition-opacity duration-800"
        style={{ opacity: phase === 'merged' ? 1 : 0.15 }}
      />
      {VARIANTS.map((v) => (
        <motion.div
          key={v.label}
          className="absolute top-[44%] left-1/2 -mt-[68px] -ml-[55px] h-[136px] w-[110px] overflow-hidden border border-silver-muted bg-graphite-800"
          animate={
            phase === 'stacked'
              ? { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }
              : phase === 'fanned'
                ? { x: v.dx * 1.4, y: Math.abs(v.dx) * 0.15, rotate: v.rotate, scale: v.scale, opacity: 1 }
                : { x: -2, y: 26, rotate: 0, scale: 0.04, opacity: 0 }
          }
          transition={{ duration: 1, ease: [0.6, 0, 0.2, 1] }}
        >
          <img src={photoUrl} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ filter: v.filter }} />
          <span className="absolute inset-x-0 bottom-0 bg-void/85 p-[3px] text-center font-mono text-[9px] tracking-[.1em]">
            {v.label}
          </span>
        </motion.div>
      ))}
      <div
        className="absolute top-[56.5%] left-[49%] -m-[7px] h-3.5 w-3.5 rounded-full bg-lens shadow-[0_0_18px_8px_rgba(250,10,26,.8),0_0_50px_20px_rgba(250,10,26,.35)] transition-opacity delay-400 duration-600"
        style={{ opacity: phase === 'merged' ? 1 : 0 }}
      />
      <div className="absolute inset-x-0 bottom-0 text-center font-mono text-xs tracking-[.06em]">{caption}</div>
    </div>
  )
}

function ProfileStep({
  form,
  onChange,
  operator,
}: {
  form: ProfileForm
  onChange: (form: ProfileForm) => void
  operator: string
}) {
  const field = (key: keyof ProfileForm) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => onChange({ ...form, [key]: e.target.value }),
  })
  const input = 'h-10 border border-graphite-600 bg-graphite-700 px-3 outline-none focus:border-signal'
  const label = 'font-mono text-[10px] tracking-[.14em] text-silver-muted'

  return (
    <div className="grid max-w-[760px] grid-cols-2 gap-[18px]">
      <label className="flex flex-col gap-1.5">
        <span className={label}>NAME</span>
        <input className={input} autoFocus placeholder="e.g. Volunteer H" {...field('name')} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className={label}>ALIAS (OPTIONAL)</span>
        <input className={input} {...field('alias')} />
      </label>
      <label className="col-span-2 flex flex-col gap-1.5">
        <span className={label}>NOTES</span>
        <textarea
          rows={3}
          placeholder="Consent status, context for operators"
          className="resize-y border border-graphite-600 bg-graphite-700 px-3 py-2.5 outline-none focus:border-signal"
          {...field('notes')}
        />
      </label>
      <label className="col-span-2 flex flex-col gap-1.5">
        <span className={label}>TAGS (COMMA SEPARATED)</span>
        <input className={cn(input, 'font-mono text-[13px]')} placeholder="volunteer, glasses" {...field('tags')} />
      </label>
      <div className="col-span-2 font-mono text-[11px] text-silver-muted">
        Will be added by <b className="text-silver">{operator}</b> · logged
      </div>
    </div>
  )
}

function ArmedStep({
  subject,
  cameras,
  onCommand,
  onSearch,
}: {
  subject: Subject
  cameras: string[]
  onCommand: () => void
  onSearch: () => void
}) {
  return (
    <div className="flex min-h-[390px] flex-col items-center justify-center gap-4 text-center">
      <img src={mark} alt="" className="h-[150px] w-[150px] drop-shadow-[0_0_22px_rgba(250,10,26,.55)]" />
      <div className="font-display text-[28px] tracking-[.16em] [text-shadow:0_0_22px_rgba(208,208,224,.4)]">
        SUBJECT ARMED
      </div>
      <div className="font-mono text-[13px]">
        {subject.id} · {subject.name} · photo quality {formatPercent(subject.quality)}
      </div>
      <div className="font-mono text-[11px] text-silver-muted">
        {cameras.length ? `Now watching ${cameras.join(', ')}` : 'Armed for every camera you connect'} · any
        sighting arrives as CANDIDATE MATCH — UNVERIFIED
      </div>
      <div className="mt-2 flex gap-2.5">
        <Button className="h-[38px]" onClick={onCommand}>
          COMMAND CENTRE
        </Button>
        <Button variant="signal" className="h-[38px]" onClick={onSearch}>
          SEARCH RECORDINGS
        </Button>
      </div>
    </div>
  )
}
