import React from 'react';
import { INSTITUTIONS, type InstitutionId } from '../../../gameplay/Academics';

const CAPTIONS: Record<InstitutionId, [string, string]> = {
  dawn: ['Dawn University Campus', 'Dawnson, Aureline'],
  cyberium: ['Cyberium Academy Campus', 'Aureline, Orynvell'],
  regent: ['Regent Hall University', 'Angel Bay, Orynvell'],
};

/** Canonical full-bleed aerial campus maps for Miraverse higher education sites. */
export default function InstitutionScene({ institution }: { institution: InstitutionId }) {
  const school = INSTITUTIONS.find(i => i.id === institution);
  const [title, place] = CAPTIONS[institution];
  const src = school?.campusMapImage || `/media/maps/campus-${institution}.jpg`;

  return (
    <figure className={`edu-campus-scene edu-campus-scene-${institution}`}>
      <img
        src={src}
        alt={`Aerial campus map of ${title} in ${place}`}
        loading="lazy"
        decoding="async"
      />
      <figcaption>
        <strong>{title}</strong>
        <span>{place} · Campus Atlas</span>
      </figcaption>
    </figure>
  );
}
