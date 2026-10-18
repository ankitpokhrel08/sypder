// Enrol a subject from one photo in five steps: photo → detect → learn → profile → armed.

import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import mark from '../../assets/spyder-mark.png'
import { Silhouette } from '../../components/Silhouette'
import { Button, PageHeader } from '../../components/ui'
import { DEMO_PHOTO_OVERALL_QUALITY, DEMO_PHOTO_QUALITY, WATCHING_CAMERAS } from '../../data/mock'
import { cn } from '../../lib/cn'
import { useStore } from '../../state/context'
import { nextSubjectId } from '../../state/selectors'

const STEPS = ['PHOTO', 'DETECT', 'LEARN', 'PROFILE', 'ARMED'] as const
type Step = 1 | 2 | 3 | 4 | 5

interface ProfileForm {
  name: string
  alias: string
  notes: string
  tags: string
}

const EMPTY_FORM: ProfileForm = {
  name: 'Test Subject H',
  alias: '',
  notes: 'Consenting volunteer for evaluation.',
  tags: 'demo, volunteer',
}

export function AddSubjectPage() {
  // Re-mount on every navigation to /add so the flow always starts fresh.
  const location = useLocation()
  const startStep = (location.state as { startStep?: Step } | null)?.startStep ?? 1
  return <EnrolFlow key={location.key} startStep={startStep} />
}

function EnrolFlow({ startStep }: { startStep: Step }) {
  const { state, actions } = useStore()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>(startStep)
  const [multiPhoto, setMultiPhoto] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [armedId, setArmedId] = useState<string | null>(null)
  const newId = armedId ?? nextSubjectId(state)

  const arm = () => {
    if (!form.name.trim()) {
      actions.showToast('Enter a name for the subject')
      return
    }
    actions.addSubject({
      id: newId,
      name: form.name.trim(),
      alias: form.alias.trim() || '—',
      tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
      lastSeen: 'Never',
      alertCount: 0,
      status: 'watching',
      addedBy: state.operator ?? '—',
      addedAt: new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }),
      note: form.notes.trim(),
      tone: { head: '#6A6A78', body: '#454550' },
    })
    setArmedId(newId)
    setStep(5)
  }

  const next = () => (step === 4 ? arm() : setStep((s) => Math.min(5, s + 1) as Step))
  const back = () => setStep((s) => Math.max(1, s - 1) as Step)

  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-[22px] p-6">
      <PageHeader label="ADD SUBJECT" title="ENROL FROM ONE PHOTO" />

      <ol className="grid grid-cols-5 gap-1.5">
        {STEPS.map((label, i) => {
          const n = i + 1
          const current = n === step
          return (
            <li key={label} className="flex flex-col gap-2" aria-current={current ? 'step' : undefined}>
              <div
                className={cn(
                  'h-[3px]',
                  n <= step ? 'bg-signal' : 'bg-graphite-700',
                  current && 'shadow-[0_0_10px_#FA0A1A]',
                )}
              />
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
        {step === 1 && (
          <PhotoStep multiPhoto={multiPhoto} onToggleMulti={() => setMultiPhoto((m) => !m)} onPick={() => setStep(2)} />
        )}
        {step === 2 && <DetectStep minQuality={state.settings.minQuality} />}
        {step === 3 && <LearnStep />}
        {step === 4 && <ProfileStep form={form} onChange={setForm} newId={newId} operator={state.operator ?? '—'} />}
        {step === 5 && (
          <ArmedStep
            id={newId}
            name={form.name}
            onCommand={() => navigate('/')}
            onSearch={() => {
              actions.search.selectSubject(newId)
              actions.search.reset()
              navigate('/search')
            }}
          />
        )}
      </div>

      {step < 5 && (
        <div className="flex justify-between">
          <Button className={cn('h-10 px-[18px]', step === 1 && 'text-graphite-600')} disabled={step === 1} onClick={back}>
            ← BACK
          </Button>
          <Button variant="primary" className="h-10 px-[22px]" onClick={next}>
            {step === 1 ? 'USE DEMO PHOTO →' : step === 4 ? 'ARM SUBJECT' : 'NEXT →'}
          </Button>
        </div>
      )}
    </div>
  )
}

function PhotoStep({
  multiPhoto,
  onToggleMulti,
  onPick,
}: {
  multiPhoto: boolean
  onToggleMulti: () => void
  onPick: () => void
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-stretch gap-6">
      <button
        type="button"
        onClick={onPick}
        className="flex min-h-[360px] cursor-pointer flex-col items-center justify-center gap-3 border border-dashed border-silver-muted bg-void/40 hover:border-signal hover:bg-signal/5"
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-full border border-signal text-2xl text-signal shadow-[0_0_16px_rgba(250,10,26,.35)]">
          +
        </span>
        <span className="font-display text-sm tracking-[.12em]">DROP ONE PHOTO</span>
        <span className="text-xs text-silver-muted">Front-facing, one person, face at least 120 px wide</span>
        <span className="font-mono text-[10px] text-silver-muted">
          Demo mode · real photo upload arrives with the backend
        </span>
      </button>
      <div className="flex flex-col gap-3.5">
        <p className="text-[13px] leading-relaxed">
          SPYDER needs <b>just one photo</b>. It generates variations of the face internally, so extra
          photos are optional.
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={multiPhoto}
          onClick={onToggleMulti}
          className="flex cursor-pointer items-center justify-between gap-3 border border-graphite-600 p-3 text-left"
        >
          <span className="flex flex-col gap-[3px]">
            <span className="text-[13px]">Add more photos</span>
            <span className="font-mono text-[10px] tracking-[.1em] text-candidate">EXPERIMENTAL</span>
          </span>
          <span className={cn('relative h-[22px] w-10 border border-graphite-600', multiPhoto ? 'bg-signal' : 'bg-graphite-700')}>
            <span
              className="absolute top-0.5 h-4 w-4 bg-silver transition-[left] duration-200"
              style={{ left: multiPhoto ? 20 : 2 }}
            />
          </span>
        </button>
        <p className="mt-auto font-mono text-[11px] leading-relaxed text-silver-muted">
          Only enrol consenting volunteers for this evaluation. Photos stay on this device.
        </p>
      </div>
    </div>
  )
}

const LANDMARKS = [
  { x: 43, y: 24 },
  { x: 57, y: 24 },
  { x: 50, y: 31 },
  { x: 44.5, y: 37 },
  { x: 55.5, y: 37 },
]

function DetectStep({ minQuality }: { minQuality: number }) {
  return (
    <div className="grid grid-cols-[340px_minmax(0,1fr)] items-start gap-7">
      <div className="relative aspect-[4/5] overflow-hidden border border-graphite-600 bg-hatch">
        <Silhouette shape="portrait" />
        <div className="absolute top-[9%] left-[27%] h-[38%] w-[46%] animate-reticle border-[1.5px] border-signal shadow-[0_0_14px_rgba(250,10,26,.45)]">
          <span className="absolute bottom-full -left-px bg-signal px-[5px] py-px font-mono text-[9px] text-lens">FACE 1</span>
        </div>
        {LANDMARKS.map((p) => (
          <span
            key={`${p.x}-${p.y}`}
            className="absolute -mt-[3px] -ml-[3px] h-1.5 w-1.5 rounded-full bg-lens shadow-[0_0_6px_#FA0A1A]"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
          />
        ))}
      </div>
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center gap-2.5">
          <span className="font-display text-base tracking-[.08em]">1 FACE FOUND</span>
          <span className="border border-confirmed px-[9px] py-[3px] font-mono text-[11px] text-confirmed">
            ✓ QUALITY {DEMO_PHOTO_OVERALL_QUALITY}% · GOOD
          </span>
        </div>
        {DEMO_PHOTO_QUALITY.map((row) => (
          <div key={row.label} className="grid grid-cols-[110px_minmax(0,1fr)_44px] items-center gap-3 font-mono text-[11px]">
            <span className="text-silver-muted">{row.label}</span>
            <div className="h-1 bg-graphite-700">
              <div
                className={cn('h-full', row.value >= minQuality ? 'bg-confirmed' : 'bg-candidate')}
                style={{ width: `${row.value}%` }}
              />
            </div>
            <span className="text-right">{row.value}%</span>
          </div>
        ))}
        <div className="border border-graphite-600 px-3 py-2.5 text-xs leading-normal text-silver-muted">
          If quality drops below <b className="text-silver">{minQuality}%</b> you'll see{' '}
          <span className="text-candidate">⚠ POOR PHOTO</span> here and matches will be less reliable.
        </div>
      </div>
    </div>
  )
}

const VARIANTS = [
  { label: 'ORIGINAL', dx: 0, rotate: 0, filter: 'none', scale: 1 },
  { label: 'TILTED', dx: -160, rotate: -14, filter: 'none', scale: 1 },
  { label: 'DARKER', dx: -80, rotate: 6, filter: 'brightness(.45)', scale: 1 },
  { label: 'BLURRIER', dx: 80, rotate: -6, filter: 'blur(2px)', scale: 1 },
  { label: 'SMALLER', dx: 160, rotate: 14, filter: 'none', scale: 0.7 },
]

type FanPhase = 'stacked' | 'fanned' | 'merged'

/** The photo fans out into variations that merge into one point at the spider's lens. */
function LearnStep() {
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
          style={{ filter: v.filter }}
          animate={
            phase === 'stacked'
              ? { x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }
              : phase === 'fanned'
                ? { x: v.dx * 1.4, y: Math.abs(v.dx) * 0.15, rotate: v.rotate, scale: v.scale, opacity: 1 }
                : { x: -2, y: 26, rotate: 0, scale: 0.04, opacity: 0 }
          }
          transition={{ duration: 1, ease: [0.6, 0, 0.2, 1] }}
        >
          <span className="absolute top-[16%] left-[30%] aspect-square w-[40%] rounded-full bg-[#6A6A78]" />
          <span className="absolute top-[58%] left-[12%] h-1/2 w-[76%] rounded-t-[50%] bg-[#454550]" />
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
  newId,
  operator,
}: {
  form: ProfileForm
  onChange: (form: ProfileForm) => void
  newId: string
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
        <input className={input} {...field('name')} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className={label}>ALIAS (OPTIONAL)</span>
        <input className={input} placeholder="e.g. Volunteer H" {...field('alias')} />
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
        <input className={cn(input, 'font-mono text-[13px]')} {...field('tags')} />
      </label>
      <div className="col-span-2 font-mono text-[11px] text-silver-muted">
        Will be added as <b className="text-silver">{newId}</b> by {operator} · logged
      </div>
    </div>
  )
}

function ArmedStep({
  id,
  name,
  onCommand,
  onSearch,
}: {
  id: string
  name: string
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
        {id} · {name}
      </div>
      <div className="font-mono text-[11px] text-silver-muted">
        Now watching {WATCHING_CAMERAS.join(' and ')} · any sighting arrives as CANDIDATE MATCH — UNVERIFIED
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
