import type {
  Person,
  MinistryFunction,
  Unavailability,
  Song,
  Scale,
  MinistrySettings,
} from '../types/index.ts';

export const INITIAL_FUNCTIONS: MinistryFunction[] = [
  { id: 'func-ministro', name: 'Ministro de Louvor', category: 'Voz', description: 'Condução espiritual e direção vocal do louvor' },
  { id: 'func-vocal', name: 'Vocal', category: 'Voz', description: 'Voz principal e interpretação' },
  { id: 'func-backing', name: 'Backing Vocal', category: 'Voz', description: 'Apoio vocal e harmonias' },
  { id: 'inst-violao', name: 'Violão', category: 'Cordas', description: 'Violão acústico aço ou nylon' },
  { id: 'inst-guitarra', name: 'Guitarra', category: 'Cordas', description: 'Guitarra elétrica base e solo' },
  { id: 'inst-baixo', name: 'Baixo', category: 'Cordas', description: 'Contrabaixo elétrico 4 ou 5 cordas' },
  { id: 'inst-teclado', name: 'Teclado', category: 'Teclas', description: 'Piano elétrico, sintetizadores e pads' },
  { id: 'inst-bateria', name: 'Bateria', category: 'Percussão', description: 'Bateria acústica com metrônomo' },
  { id: 'inst-cajon', name: 'Cajón', category: 'Percussão', description: 'Percussão acústica para cultos intimistas' },
  { id: 'inst-percussao', name: 'Percussão', category: 'Percussão', description: 'Pandeiro, meia-lua, shaker e efeitos' },
];

export const INITIAL_PEOPLE: Person[] = [
  {
    id: 'p-gaby',
    name: 'Gabriella Mittelstad',
    phone: '(11) 98765-4321',
    email: 'gabriella@igreja.org.br',
    functionIds: ['func-ministro', 'inst-violao'],
    status: 'ativo',
    notes: 'Líder do ministério. Ministração e condução vocal principal.',
  },
  {
    id: 'p-joao',
    name: 'João Victor Silva',
    phone: '(11) 97654-3210',
    email: 'joao.guitarra@igreja.org.br',
    functionIds: ['inst-guitarra', 'inst-violao', 'inst-baixo'],
    status: 'ativo',
    notes: 'Toca com pedaleira própria e metrônomo in-ear.',
  },
  {
    id: 'p-pedro',
    name: 'Pedro Henrique Costa',
    phone: '(11) 96543-2109',
    email: 'pedro.baixo@igreja.org.br',
    functionIds: ['inst-baixo', 'inst-violao'],
    status: 'ativo',
    notes: 'Contrabaixo 5 cordas.',
  },
  {
    id: 'p-maria',
    name: 'Maria Clara Oliveira',
    phone: '(11) 95432-1098',
    email: 'maria.teclas@igreja.org.br',
    functionIds: ['inst-teclado'],
    status: 'ativo',
    notes: 'Especialidade em pads de ambiência e piano base.',
  },
  {
    id: 'p-lucas',
    name: 'Lucas Ferreira',
    phone: '(11) 94321-0987',
    email: 'lucas.batera@igreja.org.br',
    functionIds: ['inst-bateria', 'inst-cajon', 'inst-percussao'],
    status: 'ativo',
    notes: 'Usa fone com click e guia em todos os cultos.',
  },
  {
    id: 'p-ana',
    name: 'Ana Carolina Souza',
    phone: '(11) 93210-9876',
    email: 'ana.vocal@igreja.org.br',
    functionIds: ['func-backing'],
    status: 'ativo',
    notes: 'Segunda voz, contralto e apoio vocal.',
  },
  {
    id: 'p-mateus',
    name: 'Mateus Santos',
    phone: '(11) 92109-8765',
    email: 'mateus.violao@igreja.org.br',
    functionIds: ['func-vocal', 'inst-violao', 'inst-cajon'],
    status: 'ativo',
    notes: 'Condução acústica nas quartas-feiras.',
  },
  {
    id: 'p-rafael',
    name: 'Rafael Mendes',
    phone: '(11) 91122-3344',
    email: 'rafael.perc@igreja.org.br',
    functionIds: ['inst-percussao', 'inst-cajon'],
    status: 'inativo',
    notes: 'Afastado temporariamente por motivos de estudo.',
  },
];

export const INITIAL_UNAVAILABILITIES: Unavailability[] = [
  {
    id: 'unav-1',
    personId: 'p-joao',
    type: 'periodo',
    startDate: '2026-11-22',
    endDate: '2026-11-26',
    reason: 'Viagem a trabalho',
  },
  {
    id: 'unav-2',
    personId: 'p-gaby',
    type: 'dia_unico',
    startDate: '2026-11-29',
    endDate: '2026-11-29',
    reason: 'Compromisso familiar',
  },
  {
    id: 'unav-3',
    personId: 'p-ana',
    type: 'dia_unico',
    startDate: '2026-11-25',
    endDate: '2026-11-25',
    reason: '',
  },
];

export const INITIAL_SONGS: Song[] = [
  {
    id: 'song-1',
    title: 'Bondade de Deus',
    artist: 'Isaías Saad / Bethel Music',
    originalKey: 'Ab',
    churchKey: 'F',
    bpm: 70,
    linkUrl: 'https://www.youtube.com/watch?v=mZ8q8a2Q4R0',
    linkType: 'YouTube',
    status: 'conhecida',
    notes: 'Entrada da bateria na segunda estrofe. Clímax na ponte.',
    lyrics: `Te amo, Deus, Tua graça nunca falha
Todos os dias estão em Tuas mãos
Desde quando me levanto até eu me deitar
Eu cantarei da bondade de Deus

Pois toda a minha vida foste fiel
Toda a minha vida foste tão, tão bom
Com todo o fôlego que tenho
Eu cantarei da bondade de Deus`,
    chords: `[Intro] F  Bb/F  F  Bb/F

[Verso 1]
F            Bb/F          F
Te amo, Deus, Tua graça nunca falha
C/E  Dm      Bb               C
Todos os dias estão em Tuas mãos
             Dm        Bb
Desde quando me levanto até eu me deitar
F/A          Bb      C      F
Eu cantarei da bondade de Deus

[Refrão]
Bb                        F
Pois toda a minha vida foste fiel
Bb                        F        C
Toda a minha vida foste tão, tão bom`,
  },
  {
    id: 'song-2',
    title: 'A Casa É Sua',
    artist: 'Casa Worship',
    originalKey: 'G',
    churchKey: 'G',
    bpm: 68,
    linkUrl: 'https://open.spotify.com',
    linkType: 'Spotify',
    status: 'conhecida',
    notes: 'Dinâmica suave no início, crescendo gradualmente no refrão.',
    lyrics: `A casa é Sua, nós não temos pressa
Pode se achegar, o ambiente é Teu
Essa casa é Sua, nós deixamos ela pra Você, Jesus

Apareça, que o Teu nome cresça
Enche este lugar, enche este lugar`,
    chords: `[Intro] G  D/F#  Em  C

G                   D/F#
A casa é Sua, nós não temos pressa
Em                              C
Pode se achegar, o ambiente é Teu`,
  },
  {
    id: 'song-3',
    title: 'Lugar Secreto',
    artist: 'Gabriela Rocha',
    originalKey: 'D',
    churchKey: 'C',
    bpm: 72,
    linkUrl: 'https://www.youtube.com',
    linkType: 'YouTube',
    status: 'conhecida',
    notes: 'Tom em C para facilitar a tessitura vocal nos cultos de domingo.',
    lyrics: `Tu és tudo o que eu mais quero
O meu fôlego, como eu Te amo
Estou aqui só pra Te encontrar
Ouvir Tua voz e Te contemplar`,
    chords: `[Intro] C  G/B  Am  F

C
Tu és tudo o que eu mais quero
G/B
O meu fôlego, como eu Te amo`,
  },
  {
    id: 'song-4',
    title: 'Tu És',
    artist: 'Fhop Music',
    originalKey: 'C',
    churchKey: 'C',
    bpm: 130,
    linkUrl: 'https://www.youtube.com',
    linkType: 'YouTube',
    status: 'conhecida',
    notes: 'Música rápida para abertura de culto e celebração.',
    lyrics: `Tu és o Rei da glória
O autor da salvação
Reinas para sempre
Sobre toda a criação!`,
    chords: `[Intro] C  Am  F  G

C                 Am
Tu és o Rei da glória
              F        G
O autor da salvação`,
  },
  {
    id: 'song-5',
    title: 'Ruja o Leão',
    artist: 'Talita Catanzaro',
    originalKey: 'Em',
    churchKey: 'Em',
    bpm: 74,
    linkUrl: 'https://www.youtube.com',
    linkType: 'YouTube',
    status: 'precisa_ensaio',
    notes: 'Repassar virada de bateria e convenção na ponte.',
    lyrics: `Que o Leão ruja na Terra
Que a Igreja se levante
Pois o Senhor dos Exércitos está aqui!`,
    chords: `[Intro] Em  C  G  D`,
  },
  {
    id: 'song-6',
    title: 'Graça Sobrenatural',
    artist: 'Morada',
    originalKey: 'E',
    churchKey: 'E',
    bpm: 76,
    linkUrl: 'https://www.youtube.com',
    linkType: 'YouTube',
    status: 'nova',
    notes: 'Música nova adicionada recentemente à biblioteca.',
    lyrics: `Tua graça me encontrou
Onde ninguém mais olhou
Fui transformado pelo Teu amor`,
    chords: `[Intro] E  A  C#m  B`,
  },
  {
    id: 'song-7',
    title: 'Ousado Amor',
    artist: 'Isaías Saad',
    originalKey: 'Bb',
    churchKey: 'Bb',
    bpm: 68,
    linkUrl: 'https://www.cifraclub.com.br',
    linkType: 'Outro',
    status: 'precisa_ensaio',
    notes: 'Confirmar divisão vocal na ponte.',
    lyrics: `Oh, impressionante, infinito e ousado amor de Deus
Oh, que deixa as noventa e nove só pra me encontrar`,
    chords: `Bb  Gm  F  Eb`,
  },
];

export const INITIAL_SCALES: Scale[] = [
  {
    id: 'scale-1',
    date: '2026-11-21',
    occasion: 'Sábado à noite',
    title: 'Culto de Jovens',
    participants: [
      { id: 'sp-1', personId: 'p-mateus', functionIds: ['func-ministro', 'inst-violao'] },
      { id: 'sp-2', personId: 'p-ana', functionIds: ['func-backing'] },
      { id: 'sp-3', personId: 'p-maria', functionIds: ['inst-teclado'] },
      { id: 'sp-4', personId: 'p-pedro', functionIds: ['inst-baixo'] },
    ],
    songs: [
      { songId: 'song-3', order: 1 },
      { songId: 'song-1', order: 2 },
    ],
    status: 'completa',
    notes: 'Culto acústico e intimista. Chegar às 19:00.',
  },
  {
    id: 'scale-2',
    date: '2026-11-22',
    occasion: 'Domingo de manhã',
    participants: [
      { id: 'sp-5', personId: 'p-gaby', functionIds: ['func-ministro', 'inst-violao'] },
      { id: 'sp-6', personId: 'p-maria', functionIds: ['inst-teclado'] },
      { id: 'sp-7', personId: 'p-lucas', functionIds: ['inst-bateria'] },
    ],
    songs: [
      { songId: 'song-4', order: 1 },
      { songId: 'song-1', order: 2 },
      { songId: 'song-2', order: 3 },
    ],
    status: 'completa',
    notes: 'Passagem de som às 08:30.',
  },
  {
    id: 'scale-3',
    date: '2026-11-28',
    occasion: 'Sábado à noite',
    participants: [
      { id: 'sp-8', personId: 'p-gaby', functionIds: ['func-ministro'] },
      { id: 'sp-9', personId: 'p-ana', functionIds: ['func-backing'] },
      { id: 'sp-10', personId: 'p-pedro', functionIds: ['inst-baixo'] },
    ],
    songs: [],
    status: 'em_montagem',
    notes: 'Falta definir tecladista, baterista e repertório da noite.',
  },
  {
    id: 'scale-4',
    date: '2026-11-25',
    occasion: 'Quarta-feira à noite',
    participants: [],
    songs: [],
    status: 'pendente',
    notes: 'Escala criada no planejamento mensal; aguardando seleção de músicos.',
  },
  {
    id: 'scale-5',
    date: '2026-11-29',
    occasion: 'Domingo à noite',
    participants: [],
    songs: [],
    status: 'pendente',
    notes: '',
  },
];

export const INITIAL_SETTINGS: MinistrySettings = {
  churchName: 'Igreja Comunidade Viva',
  ministryName: 'Ministério de Louvor',
  leaderName: 'Gabriella Mittelstad',
  leaderPhone: '(11) 98765-4321',
};
