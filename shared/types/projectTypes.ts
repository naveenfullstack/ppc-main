export interface ProjectFunction {
  id: string;
  functionName: string;
  script: string;
  lastChange: string;
}

export interface ProjectVariable {
  id: string;
  variableName: string;
  type: string;
  defultvalue: string;
  lastChange: string;
}

export interface Breakpoint {
  id: string;
  name: string;
  minWidth: number;
  maxWidth: number;
}

export interface ProjectState {
  id: string;
  name: string;
}

export interface GlobalComponent {
  id: string;
  name: string;
  functions: ProjectFunction[];
  variable: ProjectVariable[];
  css: string;
  html: string;
}

export interface ComponentChild {
  type: string;
  props?: Record<string, any>;
  value?: string;
  actions?: Array<{
    event: string;
    type: string;
    payload: any;
  }>;
  children?: ComponentChild[];
}

export interface PageComponent {
  type: string;
  props?: Record<string, any>;
  children?: ComponentChild[];
}

export interface PageSeo {
  title: string;
  description: string;
  keywords: string[];
  socialTitle: string;
  socialImage: string;
  socialDescription: string;
}

export interface Page {
  id: string;
  path: string;
  seo: PageSeo;
  css: string;
  html: string;
  components: PageComponent[];
  functions: ProjectFunction[];
  variable: ProjectVariable[];
}

export interface Stage {
  id: string;
  stageName: string;
  domain: string;
  envirementId: string;
  lastChange: string;
  pages: Page[];
}

export interface Project {
  id: string;
  name: string;
  slug: string;
  workspaceId: string;
  billingId: string;
  planId: string;
  favicon: string;
  breakpoints: Breakpoint[];
  state: ProjectState[];
  globalComponents: GlobalComponent[];
  stages: Stage[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateProjectInput {
  name: string;
  slug: string;
  workspaceId: string;
  billingId?: string;
  planId?: string;
  favicon?: string;
  breakpoints?: Breakpoint[];
  state?: ProjectState[];
  globalComponents?: GlobalComponent[];
  stages?: Stage[];
}

export interface UpdateProjectInput {
  name?: string;
  slug?: string;
  billingId?: string;
  planId?: string;
  favicon?: string;
  breakpoints?: Breakpoint[];
  state?: ProjectState[];
  globalComponents?: GlobalComponent[];
  stages?: Stage[];
}
