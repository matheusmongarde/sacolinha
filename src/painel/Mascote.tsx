import { useEffect, useRef, useState } from 'react';
import type { AvatarDefinition } from 'open-bot-avatar';
import type { MountedAvatar } from 'open-bot-avatar/dom';
import definicao from './sacolinha.json';

/** A Sacolinha de pelúcia. Fica parada, como uma foto, e ganha vida com o mouse em cima; `vivo` é para quando a loja está trabalhando, porque viva ela redesenha sem parar. Enquanto a pelúcia não chega, aparece a lisa. */
export function Mascote({ estado = 'idle', feliz = false, vivo = false }: { estado?: 'idle' | 'working' | 'waiting' | 'done'; feliz?: boolean; vivo?: boolean }) {
  const host = useRef<HTMLSpanElement>(null); const boneca = useRef<MountedAvatar | null>(null); const [chegou, setChegou] = useState(false);
  const jeito = { state: estado, mood: feliz ? 'happy' as const : 'neutral' as const, still: !vivo }; const agora = useRef(jeito); agora.current = jeito;
  useEffect(() => {
    let foi = false;
    Promise.all([import('open-bot-avatar/dom'), import('open-bot-avatar/materials/fluffy')]).then(([{ mountAvatar }, { fluffy }]) => {
      if (foi || !host.current) return;
      boneca.current = mountAvatar(host.current, { definition: definicao as AvatarDefinition, color: '#f0654a', eyeColor: '#15171c', depth: 9, material: fluffy, followPointer: true, label: '', ...agora.current }); setChegou(true);
    }).catch(() => undefined); // sem internet ou sem placa de vídeo, fica a lisa
    return () => { foi = true; boneca.current?.destroy(); boneca.current = null; };
  }, []);
  useEffect(() => { boneca.current?.update(agora.current); }, [estado, feliz, vivo]);
  const acorda = (sim: boolean) => { if (!vivo) boneca.current?.update({ still: !sim }); };
  return <span className="mascote" aria-hidden="true" onPointerEnter={() => acorda(true)} onPointerLeave={() => acorda(false)}>{!chegou && <img src="/sacolinha.svg" alt="" />}<span ref={host} /></span>;
}
