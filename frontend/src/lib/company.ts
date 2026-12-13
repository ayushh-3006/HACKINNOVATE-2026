export interface CompanyProfile {
  id: string;
  name: string;
  city: string;
  state: string;
  category?: string;
  description?: string;
  yearsActive?: number;
  certifications?: string[];
}
