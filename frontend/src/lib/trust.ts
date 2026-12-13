export interface TrustIndicators {
  profileCompleteness: number;
  yearsActive?: number;
  activeListingsCount?: number;
  certificationsSelfReported?: boolean;
  notes?: string[];
}

export interface TrustSummaryData {
  trustIndicators: TrustIndicators;
}

export interface MatchingEvaluationReport {
  datasetNotice: string;
  metrics: {
    precisionAt5: string | number;
    constraintAccuracy: string | number;
    correctExclusionDecisions: number;
    totalExpectedExclusions: number;
  };
  datasetSize: {
    seededCompanies: number;
    seededListings: number;
  };
  queryResults: {
    queryId: string;
    label: string;
    precisionAt5: string | number;
    predictedTop5: { companyName: string; score: number }[];
  }[];
  constraintResults: {
    caseId: string;
    label: string;
    passed: boolean;
  }[];
  knownLimitations: string[];
}

export async function fetchTrustSummary(_token: string): Promise<TrustSummaryData> {
  void _token;
  return {
    trustIndicators: {
      profileCompleteness: 0,
    },
  };
}

export async function fetchEvaluationReport(_token: string): Promise<MatchingEvaluationReport> {
  void _token;
  return {
    datasetNotice: "Sample dataset preview",
    metrics: {
      precisionAt5: "0%",
      constraintAccuracy: "0%",
      correctExclusionDecisions: 0,
      totalExpectedExclusions: 0,
    },
    datasetSize: {
      seededCompanies: 0,
      seededListings: 0,
    },
    queryResults: [],
    constraintResults: [],
    knownLimitations: [],
  };
}
