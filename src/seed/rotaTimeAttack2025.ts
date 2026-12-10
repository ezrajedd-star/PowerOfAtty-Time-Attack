import type { CarClass } from '../lib/classes';

// Power of Atty by Rota Time Attack (December 2025): official best laps per
// class entry, from the published results sheet. Imported once from
// Admin → Historical data as a finalized event that shows best laps only.
export const ROTA_2025_EVENT = {
  id: 'power-of-atty-2025-rota',
  name: 'Power of Atty by Rota Time Attack',
};

export interface SeedResult {
  cls: CarClass;
  carNumber: string;
  driver: string;
  car: string;
  best: string; // seconds, as printed
}

export const ROTA_2025_RESULTS: SeedResult[] = [
  { cls: 'Street', carNumber: '15', driver: 'Jaric', car: 'Yaris', best: '34.093' },
  { cls: 'Street', carNumber: '10', driver: 'Rianno', car: 'Brio', best: '35.265' },
  { cls: 'Street', carNumber: '19', driver: 'Curbie', car: 'Swift AT', best: '35.406' },
  { cls: 'Street', carNumber: '23', driver: 'Harold', car: 'Brio', best: '35.844' },
  { cls: 'Street', carNumber: '24', driver: 'Alfonso', car: 'Civic ESi', best: '35.875' },
  { cls: 'Street', carNumber: '12', driver: 'Ivan', car: 'Civic ESi', best: '36.406' },
  { cls: 'Street', carNumber: '24', driver: 'Clara', car: 'Civic ESi', best: '36.890' },
  { cls: 'Street', carNumber: '8', driver: 'Matteo', car: 'Vios 1.3', best: '36.453' },
  { cls: 'Street', carNumber: '18', driver: 'George', car: 'Mirage 1.3', best: '37.359' },
  { cls: 'Street', carNumber: '44', driver: 'Breigh', car: 'Picanto', best: '38.235' },

  { cls: 'Super Street', carNumber: '15', driver: 'Jaric', car: 'Yaris', best: '32.641' },
  { cls: 'Super Street', carNumber: '2', driver: 'Robin', car: 'Civic EG B20', best: '33.063' },
  { cls: 'Super Street', carNumber: '0', driver: 'Alfonso', car: 'Corolla 4AF', best: '33.500' },
  { cls: 'Super Street', carNumber: '0', driver: 'Khalil', car: 'Corolla 4AF', best: '33.531' },
  { cls: 'Super Street', carNumber: '18', driver: 'George', car: 'BYD Seal', best: '34.375' },
  { cls: 'Super Street', carNumber: '17', driver: 'Kirk', car: 'Brio', best: '34.750' },
  { cls: 'Super Street', carNumber: '11', driver: 'Dexter', car: 'Yaris', best: '35.406' },
  { cls: 'Super Street', carNumber: '21', driver: 'Eric', car: 'Civic EG', best: '35.547' },

  { cls: 'Mod', carNumber: '85', driver: 'Jarond', car: 'Yaris', best: '31.922' },
  { cls: 'Mod', carNumber: '35', driver: 'Oscar', car: 'GR Yaris', best: '31.968' },
  { cls: 'Mod', carNumber: '85', driver: 'Rex', car: 'Yaris', best: '32.235' },
  { cls: 'Mod', carNumber: '33', driver: 'Ebb', car: 'Miata NA 1.8', best: '32.765' },
  { cls: 'Mod', carNumber: '13', driver: 'Norris', car: 'Civic EG B16', best: '34.328' },

  { cls: 'Pro-Mod', carNumber: '25', driver: 'Clifton', car: 'Civic FK8', best: '29.766' },
  { cls: 'Pro-Mod', carNumber: '29', driver: 'Paul', car: 'GR Yaris', best: '30.984' },
  { cls: 'Pro-Mod', carNumber: '26', driver: 'Jude', car: 'Integra DC2', best: '31.469' },
  { cls: 'Pro-Mod', carNumber: '7', driver: 'Seven', car: 'Yaris', best: '32.125' },

  { cls: 'Open', carNumber: '22', driver: 'Mark', car: 'EVO 8 RS', best: '29.656' },
  { cls: 'Open', carNumber: '1', driver: 'Jojo', car: 'Miata NA 1.8', best: '29.781' },
  { cls: 'Open', carNumber: '5', driver: 'Jong', car: 'FF5 818', best: '30.125' },
  { cls: 'Open', carNumber: '30', driver: 'Ken', car: 'Civic FD K20', best: '31.797' },
];
