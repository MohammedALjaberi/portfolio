import type { ReactNode } from "react";
import {
  SiAxios,
  SiCss3,
  SiExpress,
  SiFigma,
  SiGit,
  SiGithub,
  SiHtml5,
  SiJavascript,
  SiJest,
  SiMongodb,
  SiNextdotjs,
  SiNodedotjs,
  SiPrisma,
  SiReact,
  SiReacthookform,
  SiReactquery,
  SiReactrouter,
  SiRedux,
  SiShadcnui,
  SiStorybook,
  SiTailwindcss,
  SiTypescript,
  SiVuedotjs,
  SiZod,
} from "react-icons/si";

export interface Technology {
  name: string;
  icon: ReactNode;
  /** Brand colour. Left out for black-and-white logos, which follow the theme. */
  color?: string;
}

/**
 * Everything named in the skills, projects and experience on this page, in the
 * order it gets threaded. Neighbours are chosen to keep the colours mixed.
 */
export const TECHNOLOGIES: Technology[] = [
  { name: "HTML5", icon: <SiHtml5 />, color: "#e34f26" },
  { name: "CSS3", icon: <SiCss3 />, color: "#1572b6" },
  { name: "JavaScript", icon: <SiJavascript />, color: "#e8c400" },
  { name: "TypeScript", icon: <SiTypescript />, color: "#3178c6" },
  { name: "React", icon: <SiReact />, color: "#22b8dc" },
  { name: "Git", icon: <SiGit />, color: "#f05032" },
  { name: "Next.js", icon: <SiNextdotjs /> },
  { name: "Tailwind CSS", icon: <SiTailwindcss />, color: "#06b6d4" },
  { name: "Vue.js", icon: <SiVuedotjs />, color: "#41b883" },
  { name: "Storybook", icon: <SiStorybook />, color: "#ff4785" },
  { name: "React Query", icon: <SiReactquery />, color: "#ff4154" },
  { name: "GitHub", icon: <SiGithub /> },
  { name: "Redux", icon: <SiRedux />, color: "#764abc" },
  { name: "Figma", icon: <SiFigma />, color: "#f24e1e" },
  { name: "Node.js", icon: <SiNodedotjs />, color: "#5fa04e" },
  { name: "React Hook Form", icon: <SiReacthookform />, color: "#ec5990" },
  { name: "shadcn/ui", icon: <SiShadcnui /> },
  { name: "Zod", icon: <SiZod />, color: "#4a7fd6" },
  { name: "Jest", icon: <SiJest />, color: "#c63d14" },
  { name: "MongoDB", icon: <SiMongodb />, color: "#47a248" },
  { name: "Express", icon: <SiExpress /> },
  { name: "Axios", icon: <SiAxios />, color: "#7a5cff" },
  { name: "React Router", icon: <SiReactrouter />, color: "#e0444a" },
  { name: "Prisma", icon: <SiPrisma /> },
];
