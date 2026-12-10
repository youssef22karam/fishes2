import { memo, useMemo, useState } from 'react';
import { ArrowUpRight, BookOpen, Camera, ChevronRight, Dna, Fish, Ruler, RotateCw, ScanLine, Waves, X } from 'lucide-react';
import Profile from './Profile';
import Thumb from './Thumb';
import { HABITAT } from '../gen/habitats';
import { LINEAGES, NICHE_INFO } from '../gen/lineages';
import { STRATEGY_INFO } from '../gen/pigment';
import { SPECIES_BY_ID, type GenFish } from '../gen/generate';
import { BodyModel } from '../engine/model';
import { cephalofoilOf, isBillfish } from '../engine/anatomy';
import { isSeadragon } from '../engine/horseHead';
import type { ViewName } from './Viewer';

const REPO = 'youssef22karam/fish-images';
const ART = new Set(['tiger-shark', 'reef-manta-ray', 'warty-frogfish', 'longhorn-cowfish', 'peacock-flounder', 'guppy', 'porcupinefish', 'siamese-fighting-fish', 'great-white-shark', 'blue-shark', 'southern-stingray', 'atlantic-mudskipper']);
interface ImgProps { id: string; thumb?: boolean; className?: string; alt?: string }
export function RefImg(props: ImgProps) { return <Photo key={props.id} {...props} />; }
function Photo({ id, thumb, className, alt }: ImgProps) {
  const [attempt, setAttempt] = useState(0);
  const path = `${id}/01_${id}.jpg`;
  const cdn = `https://cdn.jsdelivr.net/gh/${REPO}@main/${path}`;
  const raw = `https://raw.githubusercontent.com/${REPO}/main/${path}`;
  const urls = [
    ...(['scalloped-hammerhead', 'swordfish', 'ocean-sunfish'].includes(id) ? [`./references/${id}.jpg`] : []),
    ...(ART.has(id) ? [`./references/${id}.webp`] : []),
    ...(thumb ? [`https://wsrv.nl/?url=${encodeURIComponent(cdn)}&w=120&h=84&fit=cover&output=webp`] : []),
    cdn, raw,
  ];
  const sp = SPECIES_BY_ID[id];
  if (attempt >= urls.length) return <span className={`${className ?? ''} photo-empty`}>
    {sp ? <Thumb sp={sp} w={thumb ? 42 : 180} h={thumb ? 24 : 65} /> : <Fish size={24} />}
    {!thumb && <small>Reference photograph unavailable</small>}
  </span>;
  return <img src={urls[attempt]} loading={thumb ? 'lazy' : 'eager'} decoding="async" alt={alt ?? ''} className={className} onError={() => setAttempt((n) => n + 1)} />;
}
interface Props {
  fish: GenFish;
  census: GenFish[];
  onPick: (f: GenFish) => void;
  onRecensus: () => void;
  onClose: () => void;
  onInspect: (view: ViewName) => void;
  view: ViewName;
}
const lengthLabel = (m: number) => m >= 1 ? `${m.toFixed(m >= 10 ? 1 : 2).replace(/0$/, '')} m` : `${Math.round(m * 100)} cm`;
function FieldGuide({ fish, census, onPick, onRecensus, onClose, onInspect, view }: Props) {
  const sp = fish.species, H = HABITAT[fish.habitat], horse = sp.horse;
  const dragon = !!horse && isSeadragon(horse);
  const anatomy = useMemo(() => {
    if (horse) return [
      { name: 'Tubular suction mouth', detail: 'A small, toothless opening at the tip of the snout', view: 'front' as const },
      { name: dragon ? 'Head & operculum' : 'Integrated coronet', detail: dragon ? 'A narrow snout and gill cover with lateral eyes' : 'A low bony crest that grows out of the skull', view: 'portrait' as const },
      { name: dragon ? 'Tapered tail' : 'Prehensile tail', detail: dragon ? 'A trailing tail with no separate fin' : 'A flexible coil of articulated bony rings', view: 'tail' as const },
    ];
    const model = new BodyModel(sp, 1);
    const items: { name: string; detail: string; view: ViewName }[] = [];
    if (cephalofoilOf(sp)) {
      items.push({ name: 'Cephalofoil & eyes', detail: 'Lateral orbits at the outer wing tips', view: 'top' });
      items.push({ name: 'Ventral mouth', detail: 'Arched jaw behind the sensory foil', view: 'below' });
    } else if (isBillfish(sp)) {
      items.push({ name: sp.rostrum?.kind === 'sword' ? 'Integrated sword bill' : 'Integrated spear bill', detail: 'Continuous upper jaw, articulated mandible', view: 'portrait' });
    }
    if (model.gills.length) {
      const slits = model.gills.length > 1;
      items.push({ name: slits ? `${model.gills.length} branchial slits` : model.gills[0].kind === 'opercle' ? 'Operculum & gill arches' : 'Branchial opening', detail: slits ? 'Recessed openings with respiratory motion' : 'Layered tissue and a breathing free margin', view: 'gills' });
    }
    if (sp.fins.caudal.type !== 'none') {
      const name = fish.telemetry?.tailSummary
        ? `${fish.telemetry.tailSummary[0].toUpperCase()}${fish.telemetry.tailSummary.slice(1)}`
        : (({ hetero: 'Heterocercal', hypo: 'Hypocercal', doubleEm: 'Double-emarginate', diphy: 'Diphycercal' } as Record<string, string>)[sp.fins.caudal.type] ?? sp.fins.caudal.type);
      items.push({ name: sp.fins.caudal.curve ? 'Tail fin' : `${name[0].toUpperCase()}${name.slice(1)} tail`, detail: fish.telemetry?.tailSummary ?? 'Tapered lobes and a continuous fin root', view: 'tail' });
    } else {
      items.push({ name: 'Tail absent / prehensile', detail: fish.telemetry?.tailSummary ?? 'No separate caudal fin — body tapers or curls directly', view: 'tail' });
    }
    if (sp.suckers?.length) {
      const sk = sp.suckers[0];
      items.push({
        name: sk.site === 'dorsal' ? 'Laminated dorsal sucker' : 'Ventral pelvic adhesive cup',
        detail: sk.site === 'dorsal' ? 'Modified cranial dorsal fin forming a vacuum disc' : 'Fused pelvic fins forming a ventral suction pad',
        view: sk.site === 'dorsal' ? 'top' : 'below',
      });
    }
    return items;
  }, [sp, horse, dragon, fish.telemetry]);
  const base = SPECIES_BY_ID[fish.anchor];
  const strategy = fish.strategy === 'inherited' ? null : STRATEGY_INFO[fish.strategy];
  const lineage = fish.clade ?? LINEAGES[fish.lineage].name, niche = NICHE_INFO[fish.niche].name;
  return <>
    <header className="field-header">
      <div><span className="section-label"><BookOpen size={16} /> Field Guide</span><span className="field-subtitle">Specimen data &amp; reference</span></div>
      <button aria-label="Close field guide" title="Close field guide" className="icon-button" onClick={onClose}><X size={16} /></button>
    </header>
    <div className="field-scroll scroll-area" key={fish.key}>
      {fish.plan ? <section className="reference-section">
        <div className="section-heading"><h2 className="section-label"><Camera size={15} /> Open-ended procedural specimen</h2></div>
        <div className="reference-photo novo-card">
          <Thumb sp={sp} w={300} h={150} />
          <span className="reference-caption"><span>{fish.telemetry ? fish.telemetry.lifestyle.label : fish.clade}</span></span>
        </div>
        <p className="reference-note">
           {horse
             ? dragon
               ? 'A procedural seadragon with an elongated snout and a trailing tail. Marine lobes grow from the skin for camouflage, not propulsion.'
               : 'An upright seahorse with a curved neck, ring armour and a gripping tail. Its narrow, toothless snout opens at the tip to draw in prey.'
             : fish.telemetry
            ? `Body plan: ${fish.telemetry.bodyPlan}. ${fish.telemetry.feedingLabel}. ${fish.telemetry.eyeLabel}. ${fish.telemetry.tailSummary}.`
            : `No atlas parent and no photograph exists: this body outline, head, fin architecture and tail were grown from the ${H.name.toLowerCase()}’s physics and a ${niche.toLowerCase()} diet.`}
        </p>
        {fish.telemetry && (
          <div className="guide-tags" style={{ marginTop: 8 }}>
            {fish.telemetry.appendages.slice(0, 6).map((a) => <span key={a}>{a}</span>)}
          </div>
        )}
      </section> : <section className="reference-section">
        <div className="section-heading"><h2 className="section-label"><Camera size={15} /> Reference photograph</h2></div>
        <a className="reference-photo" href={`https://github.com/${REPO}/tree/main/${fish.anchor}`} title="Open the reference in fish-images" target="_blank" rel="noreferrer">
          <RefImg id={fish.anchor} alt={`${base?.name ?? fish.common}, reference photograph`} className="reference-image" />
          <span className="reference-caption"><span>{base?.name ?? fish.common}</span><ArrowUpRight size={15} /></span>
        </a>
        {!fish.real && <p className="reference-note">Primary parent reference</p>}
      </section>}
      <section className="field-section profile-section">
        <div className="section-heading"><h2 className="section-label"><Ruler size={15} /> Morphometrics</h2><span className="mono profile-label">LATERAL</span></div>
        <div className="profile-frame"><Profile sp={sp} /></div>
         <div className="profile-legend">{!horse && <><span><i className="legend-jaw"/> Oral cleft</span><span><i className="legend-hinge"/> Jaw hinge</span></>}<span><i className="legend-eye"/> Orbit</span></div>
        <dl className="metric-grid">
          <div><dt>Est. length</dt><dd>{lengthLabel(sp.lenM)}</dd></div>
           {horse ? <>
             <div><dt>Trunk rings</dt><dd>{horse.ringsT}</dd></div>
             <div><dt>Tail rings</dt><dd>{horse.ringsC}</dd></div>
           </> : <>
             <div><dt>Body depth</dt><dd>{(sp.body.D * 100).toFixed(1)}<small>% SL</small></dd></div>
             <div><dt>Gape</dt><dd>{(sp.mouth.gape * 100).toFixed(1)}<small>% SL</small></dd></div>
           </>}
        </dl>
      </section>
      <section className="field-section anatomy-inspector">
        <div className="section-heading"><h2 className="section-label"><ScanLine size={15} /> Anatomy inspector</h2><span className="mono profile-label">EXPLORE</span></div>
        <div className="anatomy-list">{anatomy.map((item, i) => <button key={item.name} className={view === item.view ? 'active' : ''} onClick={() => onInspect(item.view)} aria-label={`Inspect ${item.name}`}>
          <span className="anatomy-number">{String(i + 1).padStart(2, '0')}</span><span><strong>{item.name}</strong><small>{item.detail}</small></span><ArrowUpRight size={14} />
        </button>)}</div>
      </section>
      <section className="field-section specimen-notes">
        <h2 className="section-label"><ScanLine size={15} /> Species notes</h2>
        <h3>{fish.common}</h3>
        <p className="guide-latin">{fish.latin}</p>
        <div className="guide-tags"><span>{H.name}</span><span>{niche}</span>{strategy && <span>{strategy.name}</span>}</div>
        <p className="species-prose">{fish.description}</p>
        {fish.parents.length > 0 && <p className="parentage"><strong>Parentage</strong> {fish.parents.map((p) => `${p.name} (${Math.round(p.share * 100)}%)`).join(' × ')}</p>}
        <p className="lineage-label">{lineage}</p>
      </section>
      {fish.genome.length > 0 && <section className="field-section genome-section">
        <h2 className="section-label"><Dna size={15} /> Genome traits</h2>
        <div className="genome-bars">{fish.genome.map((g) => <div key={g.k} title={`${g.lo} → ${g.hi}`}><span>{g.k}</span><span className="genome-bar"><b style={{ width: `${Math.round(Math.min(1, Math.max(0, g.v)) * 100)}%` }} /></span></div>)}</div>
      </section>}
      {fish.notes.length > 0 && <section className="field-section guide-adaptations">
        <h2 className="section-label"><Waves size={15} /> Adaptations</h2>
        {fish.notes.map((n, i) => <div key={i}><strong>{n.title}</strong><p>{n.text}</p></div>)}
      </section>}
      <section className="field-section census-section">
        <div className="section-heading"><h2 className="section-label"><Fish size={15} /> Ecosystem census</h2><button className="icon-button" title="Refresh census" aria-label="Refresh census" onClick={onRecensus}><RotateCw size={14} /></button></div>
        <p>Other specimens in the {H.name.toLowerCase()}.</p>
        {census.map((f) => <button key={f.key} className={`specimen-row ${f.key === fish.key ? 'selected' : ''}`} onClick={() => onPick(f)}><Thumb sp={f.species} w={49} h={27} /><span><strong>{f.common}</strong><small>{NICHE_INFO[f.niche].name} · {f.real ? 'Known' : 'Procedural'}</small></span><ChevronRight size={13} /></button>)}
      </section>
    </div>
  </>;
}
export default memo(FieldGuide, (a, b) => a.fish === b.fish && a.census === b.census && a.view === b.view);
