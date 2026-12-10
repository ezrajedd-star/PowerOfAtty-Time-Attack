// Kartzone top 30 overall lap times, as published on the track's records board.
// Loaded once from Admin → Historical data; edit them in the Records tab afterwards.
export interface SeedRecord {
  driver: string;
  car: string;
  time: string; // seconds, as printed
  year: number;
  class: string;
}

export const KARTZONE_TOP_30: SeedRecord[] = [
  { driver: 'Mark P.', car: 'Honda Civic EK', time: '29.313', year: 2023, class: 'Open' },
  { driver: 'Julian N.', car: 'Toyota Corolla 4AG', time: '29.500', year: 2024, class: 'Open' },
  { driver: 'Mark P.', car: 'Lancer Evo9 RS2', time: '29.610', year: 2024, class: 'Open' },
  { driver: 'Jong K.', car: 'FF5 818 H6', time: '29.656', year: 2023, class: 'Proto' },
  { driver: 'Jojo L.', car: 'CRG Miata NA', time: '30.688', year: 2024, class: 'Open' },
  { driver: 'Manu M.', car: 'MACS GDB STI', time: '30.812', year: 2024, class: 'Open' },
  { driver: 'Jesse G.', car: 'CRG Silver Miata', time: '30.834', year: 2021, class: 'Open' },
  { driver: 'Clifton P.', car: 'FK8 Type R', time: '30.860', year: 2024, class: 'Modified' },
  { driver: 'Manu M.', car: 'GC8 STI RA V.5', time: '30.875', year: 2023, class: 'Open' },
  { driver: 'Jojo L.', car: 'Lotus Miata NA', time: '30.922', year: 2023, class: 'Open' },
  { driver: 'Jong K.', car: 'Subaru GC8 H6', time: '31.495', year: 2021, class: 'Open' },
  { driver: 'Manu M.', car: 'Miata SR20DE', time: '31.500', year: 2021, class: 'Open' },
  { driver: 'Jette C.', car: 'Miata NA', time: '31.635', year: 2020, class: 'Open' },
  { driver: 'Roni', car: 'Subaru VA STI', time: '31.846', year: 2020, class: 'Modified' },
  { driver: 'Bryco M.', car: 'Civic EG', time: '32.028', year: 2023, class: 'Open' },
  { driver: 'Ken N.', car: 'Civic FD', time: '32.125', year: 2023, class: 'Modified' },
  { driver: 'Seven A.', car: 'Civic EG', time: '32.172', year: 2023, class: 'Modified' },
  { driver: 'Jarond M.', car: 'Vios Cup Car', time: '32.219', year: 2023, class: 'Modified' },
  { driver: 'Gerard J.', car: 'Miata NA', time: '32.297', year: 2023, class: 'Modified' },
  { driver: 'Norris S.', car: 'Corolla', time: '32.453', year: 2023, class: 'Open' },
  { driver: 'Sven S.', car: 'ND2 RF AT', time: '32.469', year: 2024, class: 'Modified' },
  { driver: 'Pio N.', car: 'Subaru GDB', time: '32.607', year: 2020, class: 'Modified' },
  { driver: 'Jude O.', car: 'Honda VTi', time: '33.015', year: 2023, class: 'Modified' },
  { driver: 'Rex A.', car: 'Yaris', time: '33.100', year: 2024, class: 'Super Street' },
  { driver: 'Ebb D.', car: 'Miata NA 1.8', time: '33.188', year: 2023, class: 'Modified' },
  { driver: 'Dodot P.', car: 'Nissan March', time: '33.275', year: 2023, class: 'Super Street' },
  { driver: 'Oscar S.', car: 'GR Yaris', time: '33.344', year: 2024, class: 'Modified' },
  { driver: 'Randy P.', car: 'Lancer Evo5/6', time: '33.458', year: 2020, class: 'Modified' },
  { driver: 'Francis U.', car: 'Subaru STI VA', time: '33.728', year: 2020, class: 'Modified' },
  { driver: 'Mickel T.', car: 'Lancer Turbo', time: '33.750', year: 2023, class: 'Modified' },
];
