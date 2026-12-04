import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../hooks/useAuth';
import { Menu, X, Sparkles, LogOut, ShieldCheck, ChevronUp, ChevronDown } from 'lucide-react';
import classNames from 'classnames';
import { useBranding } from '../../lib/useBranding';

const Navbar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  // Admin link visible to leaders and platform administrators
  const isLeaderOrAdmin =
    user?.role === 'teacher' ||
    user?.role === 'facilitator' ||
    user?.role === 'site_leader' ||
    user?.role === 'site_administrator' ||
    user?.role === 'research_lead' ||
    user?.role === 'platform_administrator';
  const [isOpen, setIsOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  // Shared by both the desktop hover dropdown and the mobile menu — each
  // dropdown group (AI Pathways, Learning, Community Impact) is its own
  // accordion section, closed by default, keyed by `${link.name}:${group.id}`.
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const toggleGroup = (key: string) =>
    setOpenGroups(prev => ({ ...prev, [key]: !prev[key] }));
  const [researchPrograms, setResearchPrograms] = useState<{name: string; path: string}[]>([
    { name: 'AI Learning Lab', path: '/research/ai-learning-lab' },
    { name: 'IGiTREE',         path: '/research/igitree'         },
  ]);

  useEffect(() => {
    supabase
      .from('research_programs')
      .select('slug, title')
      .eq('status', 'active')
      .order('created_at')
      .then(({ data }) => {
        if (data?.length) {
          const dynamic = data.map((p: any) => ({
            name: p.title,
            path: `/research/${p.slug}`,
          }));
          setResearchPrograms([...dynamic, { name: '+ Propose Research', path: '/research/new' }]);
        } else {
          setResearchPrograms(prev => [...prev, { name: '+ Propose Research', path: '/research/new' }]);
        }
      });
  }, []);
  const branding = useBranding();

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate('/login');
  };

  const navigationLinks = [
    { name: 'Home', path: '/home', shorthand: 'Home' },
    {
      name: 'Foundations',
      shorthand: 'Foundations',
      dropdown: [
        { name: 'English Skills', path: '/english-skills' },
        { name: 'Math Skills',    path: '/math-skills'    },
        { name: 'Science Skills', path: '/science-skills' },
      ],
    },
    {
      name: 'Learning',
      shorthand: 'Learning',
      // AI gets its own collapsible group (these two are the same subject,
      // not two unrelated dropdown rows); Vibe Coding and the Creative AI
      // tools moved here from AI Pathways — they're techniques/tools to
      // learn, not vocational pathways. Financial Literacy and Solar
      // Engineering stand alone: not AI, not a group, just plain links.
      groups: [
        {
          id: 'ai',
          label: 'AI',
          items: [
            { name: 'AI Learning', path: '/learning/ai' },
            { name: 'AI Ready Skills', path: '/learning/skills' },
          ],
        },
        {
          id: 'tech-skills',
          label: 'Tech Skills',
          items: [
            { name: 'Vibe Coding', path: '/tech-skills/vibe-coding' },
          ],
        },
        {
          id: 'creative-ai-skills',
          label: 'Creative AI Skills',
          items: [
            { name: 'Create Game', path: '/tech-skills/create-game' },
            { name: 'Document Studio', path: '/tech-skills/document-studio' },
            { name: 'AI Image Creation', path: '/tech-skills/ai-image-creation' },
            { name: 'AI Voice Creation', path: '/tech-skills/ai-voice-creation' },
            { name: 'AI Video Creation', path: '/tech-skills/ai-video-creation' },
            { name: 'AI Video Studio', path: '/tech-skills/ai-video-studio' },
            { name: 'AI Content Creation', path: '/tech-skills/ai-content-creation' },
          ],
        },
      ],
      standalone: [
        { name: 'Financial Literacy', path: '/learning/financial-literacy' },
        { name: 'Solar Engineering & Installation', path: '/learning/solar-engineering' },
      ],
    },
    {
      name: 'AI Pathways',
      shorthand: 'AI Pathways',
      // Grouped instead of a flat `dropdown` — the list got too long to
      // scan. Desktop shows grouped headers (no collapse — it's already a
      // transient hover menu); mobile gets a real per-group accordion.
      // Merged the old standalone "Explore Your Path" tab in here as the
      // Discover group — there wasn't room for it as its own top-level tab.
      // Open to every role, not just learners/leaders.
      groups: [
        {
          id: 'discover',
          label: 'Discover Your Path',
          items: [
            { name: 'Explore Your Path', path: '/pathways' },
          ],
        },
        {
          id: 'coding',
          label: 'Tech',
          items: [
            { name: 'Website Builder', path: '/tech-skills/website-builder' },
            { name: 'Vite/React Web Site Development', path: '/tech-skills/web-development' },
            { name: 'Secure Backend & Database Design', path: '/tutorials/supabase-database' },
            { name: 'Full-Stack App Development', path: '/tech-skills/full-stack-development' },
            { name: 'Security & Safety', path: '/tech-skills/security-safety' },
            { name: 'AI Agentification', path: '/tech-skills/ai-workflow-development' },
            { name: 'AI Ethics & Safety Reviewer', path: '/trades/ai-ethics-safety-reviewer' },
            { name: 'AI Model Customizer', path: '/tech-skills/model-customizer-lab' },
            { name: 'Internet of Things (IoT) Technician', path: '/trades/iot' },
            { name: 'AI Automation Technician', path: '/trades/ai-automation-technician' },
            { name: 'Digital Media Specialist', path: '/trades/digital-media-specialist' },
            { name: 'GitHub Foundations GH-300 Prep', path: '/tech-skills/github-gh300' },
            { name: 'Team Software Development', path: '/tech-skills/team-software-development' },
          ],
        },
        {
          id: 'workforce-skills',
          label: 'Workforce Skills',
          items: [
            { name: 'AI for Business', path: '/tech-skills/ai-for-business' },
            { name: 'Microsoft AI-900 Prep', path: '/tech-skills/microsoft-ai900' },
            { name: 'Microsoft DP-900 Prep', path: '/tech-skills/microsoft-dp900' },
            { name: 'Microsoft AB-730 Prep', path: '/tech-skills/microsoft-ab730' },
            { name: 'Employable Tech Skills Prep', path: '/tech-skills' },
          ],
        },
        {
          // Hands-on vocational trades — advisor/consultant pages plus the
          // built /trades/:slug foundations courses that cover a trade skill.
          id: 'trades',
          label: 'Trades',
          items: [
            { name: 'Electrician', path: '/trades/electrician' },
            { name: 'Computer Repair Technician', path: '/trades/computer-repair' },
            { name: 'Computer Repair Advisor', path: '/community-impact/computer-repair' },
            { name: 'Electronics Repair Technician', path: '/trades/electronics-repair' },
            { name: 'Water & Sanitation Technician', path: '/trades/water-sanitation-technician' },
            { name: 'Infrastructure Maintenance Worker', path: '/trades/infrastructure-maintenance-worker' },
            { name: 'Vocational Skills Trainer', path: '/trades/vocational-skills-trainer' },
          ],
        },
        {
          // Farming, fishing, and animal-raising work — the Community Impact
          // advisor pages plus the matching /trades/:slug foundations courses.
          id: 'agriculture',
          label: 'Agriculture',
          items: [
            { name: 'Agriculture Consultant', path: '/community-impact/agriculture' },
            { name: 'Fishing Consultant', path: '/community-impact/fishing' },
            { name: 'Animal Husbandry Advisor', path: '/community-impact/animal-husbandry' },
            { name: 'Climate-Smart Farmer', path: '/trades/climate-smart-farming' },
            { name: 'Animal Health Worker', path: '/trades/animal-health' },
          ],
        },
        {
          // Clinical and public-health work — the Healthcare Navigator
          // advisor page plus the built /trades/:slug foundations courses
          // that cover a health role.
          id: 'healthcare',
          label: 'Healthcare',
          items: [
            { name: 'Healthcare Navigator', path: '/community-impact/healthcare' },
            { name: 'Community AI Health Worker', path: '/trades/community-ai-health-worker' },
            { name: 'Nurse / Clinical Worker', path: '/trades/nurse-clinical-worker' },
            { name: 'Nutrition & Public Health Educator', path: '/trades/nutrition-public-health-educator' },
            { name: 'Caregiver (Elder / Disability Support)', path: '/trades/caregiver-elder-disability-support' },
          ],
        },
        {
          // Same pages as the Community Impact dropdown — cross-listed here
          // because they're also AI-trained, AI-supported pathways, not
          // just a Community Impact category.
          id: 'community-impact',
          label: 'Community Impact',
          items: [
            { name: 'AI Ambassadors (AI Mentoring)', path: '/community-impact/ai-ambassadors' },
            { name: 'Entrepreneurship Consultant', path: '/community-impact/entrepreneurship' },
            { name: 'NGO / Nonprofit Program Worker', path: '/trades/ngo-nonprofit-program-worker' },
            { name: 'Social Worker / Case Worker', path: '/trades/social-worker-case-worker' },
            { name: 'Environmental Conservation Worker', path: '/trades/environmental-conservation-worker' },
          ],
        },
        {
          // Trade pathways from the pathway catalog, not the Community
          // Impact pages — distinct group since they're a different
          // cluster (education/mentoring) with their own curriculum.
          id: 'education-mentoring',
          label: 'Education & Mentoring',
          items: [
            { name: 'Early Childhood Educator', path: '/trades/early-childhood-educator' },
          ],
        },
      ],
    },
    {
      name: 'Certifications',
      shorthand: 'Certs',
      // Grouped exactly like AI Pathways (same parent AND child headings for
      // every item that has a Pathways equivalent) so the two tabs read as a
      // matched pair — find the pathway here, find its certification there.
      // Each item's path points at the certification page where one exists
      // yet; where a pathway has no dedicated cert page (the Trades/
      // Community-Impact pages that grade certification inline, the
      // Microsoft/GitHub exam-prep pages whose external exam IS the
      // certification, or a pathway that simply has no cert built yet),
      // it points at the pathway page itself. "Discover Your Path" is
      // dropped — there's no certification for exploring. The trailing
      // "Core & Creative Skills" group isn't part of AI Pathways; it keeps
      // the handful of certs (AI literacy, Vibe Coding, Financial Literacy,
      // Solar Engineering, the creative-AI certs) whose pathway now lives
      // under the Learning tab instead, so nothing existing gets dropped.
      groups: [
        {
          id: 'coding',
          label: 'Tech',
          items: [
            { name: 'Website Builder', path: '/certifications/website-builder' },
            { name: 'Vite/React Web Site Development', path: '/certifications/web-dev-certification' },
            { name: 'Secure Backend & Database Design', path: '/tutorials/supabase-database' },
            { name: 'Full-Stack App Development', path: '/certifications/full-stack-certification' },
            { name: 'Security & Safety', path: '/certifications/security-safety' },
            { name: 'AI Agentification', path: '/certifications/ai-workflow-dev' },
            { name: 'AI Ethics & Safety Reviewer', path: '/trades/ai-ethics-safety-reviewer' },
            { name: 'AI Model Customizer', path: '/certifications/model-customizer' },
            { name: 'Internet of Things (IoT) Technician', path: '/trades/iot' },
            { name: 'AI Automation Technician', path: '/trades/ai-automation-technician' },
            { name: 'Digital Media Specialist', path: '/trades/digital-media-specialist' },
            { name: 'GitHub Foundations GH-300 Prep', path: '/tech-skills/github-gh300' },
            { name: 'Team Software Development', path: '/certifications/team-software-development' },
          ],
        },
        {
          id: 'workforce-skills',
          label: 'Workforce Skills',
          items: [
            { name: 'AI for Business', path: '/certifications/ai-for-business' },
            { name: 'Microsoft AI-900 Prep', path: '/tech-skills/microsoft-ai900' },
            { name: 'Microsoft DP-900 Prep', path: '/tech-skills/microsoft-dp900' },
            { name: 'Microsoft AB-730 Prep', path: '/tech-skills/microsoft-ab730' },
            { name: 'Employable Tech Skills Prep', path: '/tech-skills' },
          ],
        },
        {
          id: 'trades',
          label: 'Trades',
          items: [
            { name: 'Electrician', path: '/trades/electrician' },
            { name: 'Computer Repair Technician', path: '/trades/computer-repair' },
            { name: 'Computer Repair Advisor', path: '/community-impact/computer-repair/certification' },
            { name: 'Electronics Repair Technician', path: '/trades/electronics-repair' },
            { name: 'Water & Sanitation Technician', path: '/trades/water-sanitation-technician' },
            { name: 'Infrastructure Maintenance Worker', path: '/trades/infrastructure-maintenance-worker' },
            { name: 'Vocational Skills Trainer', path: '/trades/vocational-skills-trainer' },
          ],
        },
        {
          id: 'agriculture',
          label: 'Agriculture',
          items: [
            { name: 'Agriculture Consultant', path: '/community-impact/agriculture/certification' },
            { name: 'Fishing Consultant', path: '/community-impact/fishing/certification' },
            { name: 'Animal Husbandry Advisor', path: '/community-impact/animal-husbandry/certification' },
            { name: 'Climate-Smart Farmer', path: '/trades/climate-smart-farming' },
            { name: 'Animal Health Worker', path: '/trades/animal-health' },
          ],
        },
        {
          id: 'healthcare',
          label: 'Healthcare',
          items: [
            { name: 'Healthcare Navigator', path: '/community-impact/healthcare/certification' },
            { name: 'Community AI Health Worker', path: '/trades/community-ai-health-worker' },
            { name: 'Nurse / Clinical Worker', path: '/trades/nurse-clinical-worker' },
            { name: 'Nutrition & Public Health Educator', path: '/trades/nutrition-public-health-educator' },
            { name: 'Caregiver (Elder / Disability Support)', path: '/trades/caregiver-elder-disability-support' },
          ],
        },
        {
          id: 'community-impact',
          label: 'Community Impact',
          items: [
            { name: 'AI Ambassadors (AI Mentoring)', path: '/community-impact/ai-ambassadors/certification' },
            { name: 'Entrepreneurship Consultant', path: '/community-impact/entrepreneurship/certification' },
            { name: 'NGO / Nonprofit Program Worker', path: '/trades/ngo-nonprofit-program-worker' },
            { name: 'Social Worker / Case Worker', path: '/trades/social-worker-case-worker' },
            { name: 'Environmental Conservation Worker', path: '/trades/environmental-conservation-worker' },
          ],
        },
        {
          id: 'education-mentoring',
          label: 'Education & Mentoring',
          items: [
            { name: 'Early Childhood Educator', path: '/trades/early-childhood-educator' },
          ],
        },
        {
          id: 'core-creative-skills',
          label: 'Core & Creative Skills',
          items: [
            { name: 'AI Proficiency', path: '/certifications/ai-proficiency' },
            { name: 'AI Ready Skills', path: '/certifications/ai-ready-skills' },
            { name: 'Vibe Coding', path: '/certifications/vibe-coding' },
            { name: 'Financial Literacy', path: '/certifications/financial-literacy' },
            { name: 'Solar Engineering & Installation', path: '/certifications/solar-engineering' },
            { name: 'AI Video Production', path: '/certifications/ai-video-production' },
            { name: 'AI Image Creation', path: '/certifications/ai-image-creation-cert' },
            { name: 'AI Voice Creation', path: '/certifications/ai-voice-creation' },
            { name: 'AI Content Creation', path: '/certifications/ai-content-creation' },
            { name: 'Create Game', path: '/certifications/create-game' },
            { name: 'Document Studio', path: '/certifications/document-studio' },
            { name: 'AI Video Studio', path: '/certifications/ai-video-studio' },
          ],
        },
      ],
    },
    {
      name: 'Community Impact',
      shorthand: 'Community',
      // Grouped (like AI Pathways) so Agriculture work — farming, fishing,
      // animal husbandry — reads as its own heading instead of being mixed
      // in under the general Community Impact label.
      groups: [
        {
          id: 'agriculture',
          label: 'Agriculture',
          items: [
            { name: 'Agriculture Consultant', path: '/community-impact/agriculture' },
            { name: 'Agriculture Certification', path: '/community-impact/agriculture/certification' },
            { name: 'Fishing Consultant', path: '/community-impact/fishing' },
            { name: 'Fishing Certification', path: '/community-impact/fishing/certification' },
            { name: 'Animal Husbandry Advisor', path: '/community-impact/animal-husbandry' },
            { name: 'Animal Husbandry Certification', path: '/community-impact/animal-husbandry/certification' },
          ],
        },
        {
          id: 'healthcare',
          label: 'Healthcare',
          items: [
            { name: 'Healthcare Navigator', path: '/community-impact/healthcare' },
            { name: 'Healthcare Certification', path: '/community-impact/healthcare/certification' },
            { name: 'Community AI Health Worker', path: '/trades/community-ai-health-worker' },
            { name: 'Nurse / Clinical Worker', path: '/trades/nurse-clinical-worker' },
            { name: 'Nutrition & Public Health Educator', path: '/trades/nutrition-public-health-educator' },
            { name: 'Caregiver (Elder / Disability Support)', path: '/trades/caregiver-elder-disability-support' },
          ],
        },
        {
          id: 'community-impact',
          label: 'Community Impact',
          items: [
            { name: 'AI Ambassadors', path: '/community-impact/ai-ambassadors' },
            { name: 'AI Ambassadors Certification', path: '/community-impact/ai-ambassadors/certification' },
            { name: 'Entrepreneurship Consultant', path: '/community-impact/entrepreneurship' },
            { name: 'Entrepreneurship Certification', path: '/community-impact/entrepreneurship/certification' },
            { name: 'Computer Repair Advisor', path: '/community-impact/computer-repair' },
            { name: 'Computer Repair Certification', path: '/community-impact/computer-repair/certification' },
            { name: 'NGO / Nonprofit Program Worker', path: '/trades/ngo-nonprofit-program-worker' },
            { name: 'Social Worker / Case Worker', path: '/trades/social-worker-case-worker' },
            { name: 'Environmental Conservation Worker', path: '/trades/environmental-conservation-worker' },
          ],
        },
      ],
    },
    {
      name: 'Research',
      shorthand: 'Research',
      dropdown: '__dynamic__' as any,
    },
    {
      name: 'Claude',
      shorthand: 'Claude',
      dropdown: [
        { name: 'Agent Builder', path: '/claude/agents' },
        { name: 'Use Claude',    path: '/playground'    },
        { name: 'Use Claude Together', path: '/playground/together' },
        { name: 'Systems Think', path: '/systems-think' },
      ],
    },
    { name: 'Guides', path: '/tutorials', shorthand: 'Guides' },
    { name: 'Dashboard', path: '/dashboard', shorthand: 'Dashboard' },
  ];

  const isActivePath = (path: string) => {
    if (path === '/home') {
      return location.pathname === '/' || location.pathname === '/home';
    }
    return location.pathname.startsWith(path);
  };

  // Shared style tokens — all items same size, vertically centered via items-stretch + h-full
  const navItemBase =
    'inline-flex items-center h-full px-2 text-sm font-semibold tracking-wide transition-colors whitespace-nowrap';
  const navItemActive =
    'text-purple-700 border-b-2 border-purple-600';
  const navItemIdle =
    'text-gray-600 hover:text-purple-700 border-b-2 border-transparent hover:border-purple-300';

  return (
    <nav className="bg-white shadow-xs border-b border-gray-200 sticky top-0 z-40">
      <div className="max-w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 gap-4">

          {/* Brand — driven by useBranding */}
          <div className="flex-shrink-0">
            <Link to="/home" className="flex items-center gap-1.5 group">
              {branding.logoPathLight ? (
                <img src={branding.logoPathLight} alt={branding.shortName} className="h-10 object-contain" />
              ) : (
                <>
                  <Sparkles size={20} className={`${branding.textColor} group-hover:opacity-80 transition-opacity`} />
                  <span className={`text-sm font-bold tracking-tight hidden lg:inline ${branding.textColor}`}>
                    {branding.shortName}
                  </span>
                </>
              )}
            </Link>
          </div>

          {/* Desktop nav — items-stretch so border-b-2 indicators sit flush at bar bottom */}
          <div className="hidden xl:flex items-stretch h-full flex-1 min-w-0">
            <div className="flex items-stretch gap-0.5">
              {navigationLinks.map((link) => {
                if (link.dropdown || link.groups) {
                  const isAnyActive = (
                    link.name === 'Research'
                      ? researchPrograms
                      : link.groups
                        ? [...(link.groups as any[]).flatMap(g => g.items), ...((link as any).standalone ?? [])]
                        : (link.dropdown as any[])
                  ).some((item: any) => isActivePath(item.path));
                  // Research gets teal; Claude gets violet
                  const isResearch = link.name === 'Research';
                  const isClaude   = link.name === 'Claude';
                  const activeStyle = isResearch
                    ? 'text-teal-700 border-b-2 border-teal-600'
                    : isClaude
                    ? 'text-violet-700 border-b-2 border-violet-600'
                    : navItemActive;
                  const idleStyle = isResearch
                    ? 'text-teal-600 hover:text-teal-700 border-b-2 border-transparent hover:border-teal-300'
                    : isClaude
                    ? 'text-violet-600 hover:text-violet-700 border-b-2 border-transparent hover:border-violet-300'
                    : navItemIdle;
                  const dropdownItems = link.name === 'Research'
                    ? researchPrograms
                    : link.groups
                      ? null
                      : (link.dropdown as {name:string;path:string}[]);
                  return (
                    <div
                      key={link.name}
                      className="relative flex items-stretch"
                      onMouseEnter={() => setOpenDropdown(link.name)}
                      onMouseLeave={() => setOpenDropdown(null)}
                    >
                      <button
                        className={classNames(
                          navItemBase,
                          'gap-1',
                          openDropdown === link.name || isAnyActive
                            ? activeStyle
                            : idleStyle
                        )}
                      >
                        {link.shorthand}
                        <svg
                          className="w-3 h-3 opacity-40"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2.5}
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>

                      {openDropdown === link.name && (
                        <div className="absolute top-full left-0 z-200 w-full">
                          {/* Transparent bridge — keeps hover zone continuous across the gap */}
                          <div className="h-1 w-full" />
                          <div className="bg-white rounded-md shadow-lg ring-1 ring-black/5 py-1 min-w-[230px] max-h-[75vh] overflow-y-auto">
                            {link.groups ? (
                              <>
                                {(link.groups as { id: string; label: string; items: { name: string; path: string }[] }[]).map((group, gi) => {
                                  const groupKey  = `${link.name}:${group.id}`;
                                  // Open a group that holds the current page by default, so
                                  // navigating here doesn't hide where you already are.
                                  const groupOpen = openGroups[groupKey] ?? group.items.some((item) => isActivePath(item.path));
                                  return (
                                    <div key={group.id} className={gi > 0 ? 'border-t border-gray-100 mt-1 pt-1' : ''}>
                                      <button
                                        type="button"
                                        onClick={() => toggleGroup(groupKey)}
                                        className="w-full flex items-center justify-between gap-1.5 px-4 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wide text-gray-400 hover:text-gray-600"
                                      >
                                        {group.label}
                                        {groupOpen ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                                      </button>
                                      {groupOpen && group.items.map((item) => (
                                        <Link
                                          key={item.path}
                                          to={item.path}
                                          className={classNames(
                                            'block px-4 py-2 text-sm font-medium transition-colors',
                                            isActivePath(item.path)
                                              ? 'bg-purple-50 text-purple-700'
                                              : 'text-gray-700 hover:bg-purple-50 hover:text-purple-700'
                                          )}
                                        >
                                          <span className="flex items-center gap-1.5">
                                            {item.name}
                                            {item.path === '/tech-skills' && (
                                              <span className="text-[10px] font-bold tracking-wide px-1.5 py-0.5 rounded-sm bg-amber-100 text-amber-700">
                                                ADVANCED
                                              </span>
                                            )}
                                          </span>
                                        </Link>
                                      ))}
                                    </div>
                                  );
                                })}
                                {((link as any).standalone as { name: string; path: string }[] | undefined)?.map((item) => (
                                  <div key={item.path} className="border-t border-gray-100 mt-1 pt-1">
                                    <Link
                                      to={item.path}
                                      className={classNames(
                                        'block px-4 py-2 text-sm font-medium transition-colors',
                                        isActivePath(item.path)
                                          ? 'bg-purple-50 text-purple-700'
                                          : 'text-gray-700 hover:bg-purple-50 hover:text-purple-700'
                                      )}
                                    >
                                      {item.name}
                                    </Link>
                                  </div>
                                ))}
                              </>
                            ) : (
                              dropdownItems!.map((item) => (
                                <Link
                                  key={item.path}
                                  to={item.path}
                                  className={classNames(
                                    'block px-4 py-2 text-sm font-medium transition-colors',
                                    isActivePath(item.path)
                                      ? isResearch
                                        ? 'bg-teal-50 text-teal-700'
                                        : isClaude
                                        ? 'bg-violet-50 text-violet-700'
                                        : 'bg-purple-50 text-purple-700'
                                      : isResearch
                                        ? 'text-gray-700 hover:bg-teal-50 hover:text-teal-700'
                                        : isClaude
                                        ? 'text-gray-700 hover:bg-violet-50 hover:text-violet-700'
                                        : 'text-gray-700 hover:bg-purple-50 hover:text-purple-700'
                                  )}
                                >
                                  <span className="flex items-center gap-1.5">
                                    {item.name}
                                    {item.path === '/tech-skills' && (
                                      <span className="text-[10px] font-bold tracking-wide px-1.5 py-0.5 rounded-sm bg-amber-100 text-amber-700">
                                        ADVANCED
                                      </span>
                                    )}
                                  </span>
                                </Link>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <Link
                    key={link.path}
                    to={link.path!}
                    className={classNames(
                      navItemBase,
                      isActivePath(link.path!) ? navItemActive : navItemIdle
                    )}
                  >
                    {link.shorthand}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Right-side user actions — same height/font as nav links */}
          <div className="hidden xl:flex items-stretch h-full flex-shrink-0 gap-0.5">
            {isLeaderOrAdmin && (
              <Link
                to="/admin/student-dashboard"
                className={classNames(
                  navItemBase,
                  'gap-1.5',
                  isActivePath('/admin/student-dashboard')
                    ? 'text-amber-700 border-b-2 border-amber-500'
                    : 'text-amber-600 hover:text-amber-700 border-b-2 border-transparent hover:border-amber-300'
                )}
              >
                <ShieldCheck size={14} />
                Admin
              </Link>
            )}

            <Link
              to="/profile"
              className={classNames(
                navItemBase,
                isActivePath('/profile') ? navItemActive : navItemIdle
              )}
            >
              Profile
            </Link>

            <button
              onClick={handleSignOut}
              className={classNames(
                navItemBase,
                'gap-1.5 text-gray-500 hover:text-red-600 border-b-2 border-transparent hover:border-red-300'
              )}
            >
              <LogOut size={14} />
              Sign out
            </button>
          </div>

          {/* Mobile hamburger */}
          <div className="xl:hidden flex items-center">
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="p-2 rounded-md text-gray-500 hover:text-purple-700 hover:bg-purple-50 focus:outline-hidden focus:ring-2 focus:ring-purple-500 transition-colors"
            >
              <span className="sr-only">{isOpen ? 'Close menu' : 'Open menu'}</span>
              {isOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      {isOpen && (
        <div className="xl:hidden border-t border-gray-100 bg-white">
          <div className="px-2 pt-2 pb-3 stack-y-0.5">
            {navigationLinks.map((link) => {
              if (link.dropdown || link.groups) {
                const isResearch = link.name === 'Research';
                const isClaude   = link.name === 'Claude';
                return (
                  <div key={link.name}>
                    <div className={classNames(
                      'px-3 py-1.5 text-xs font-bold uppercase tracking-wider',
                      isResearch ? 'text-teal-500' : isClaude ? 'text-violet-500' : 'text-gray-400'
                    )}>
                      {link.shorthand}
                    </div>
                    {link.groups ? (
                      <>
                        {(link.groups as { id: string; label: string; items: { name: string; path: string }[] }[]).map(group => {
                          const groupKey  = `${link.name}:${group.id}`;
                          const groupOpen = openGroups[groupKey] ?? group.items.some((item) => isActivePath(item.path));
                          return (
                            <div key={group.id}>
                              <button
                                onClick={() => toggleGroup(groupKey)}
                                className="w-full flex items-center justify-between px-5 py-1.5 text-xs font-bold uppercase tracking-wide text-gray-400"
                              >
                                {group.label}
                                {groupOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                              </button>
                              {groupOpen && group.items.map((item) => (
                                <Link
                                  key={item.path}
                                  to={item.path}
                                  className={classNames(
                                    'block px-7 py-2 rounded-md text-sm font-medium transition-colors',
                                    isActivePath(item.path)
                                      ? 'bg-purple-50 text-purple-700'
                                      : 'text-gray-600 hover:bg-purple-50 hover:text-purple-700'
                                  )}
                                  onClick={() => setIsOpen(false)}
                                >
                                  <span className="flex items-center gap-1.5">
                                    {item.name}
                                    {item.path === '/tech-skills' && (
                                      <span className="text-[10px] font-bold tracking-wide px-1.5 py-0.5 rounded-sm bg-amber-100 text-amber-700">
                                        ADVANCED
                                      </span>
                                    )}
                                  </span>
                                </Link>
                              ))}
                            </div>
                          );
                        })}
                        {((link as any).standalone as { name: string; path: string }[] | undefined)?.map((item) => (
                          <Link
                            key={item.path}
                            to={item.path}
                            className={classNames(
                              'block px-5 py-2 rounded-md text-sm font-medium transition-colors',
                              isActivePath(item.path)
                                ? 'bg-purple-50 text-purple-700'
                                : 'text-gray-600 hover:bg-purple-50 hover:text-purple-700'
                            )}
                            onClick={() => setIsOpen(false)}
                          >
                            {item.name}
                          </Link>
                        ))}
                      </>
                    ) : (
                      (link.name === 'Research' ? researchPrograms : (link.dropdown as any[])).map((item) => (
                        <Link
                          key={item.path}
                          to={item.path}
                          className={classNames(
                            'block px-5 py-2 rounded-md text-sm font-medium transition-colors',
                            isActivePath(item.path)
                              ? isResearch
                                ? 'bg-teal-50 text-teal-700'
                                : isClaude
                                ? 'bg-violet-50 text-violet-700'
                                : 'bg-purple-50 text-purple-700'
                              : isResearch
                                ? 'text-gray-600 hover:bg-teal-50 hover:text-teal-700'
                                : isClaude
                                ? 'text-gray-600 hover:bg-violet-50 hover:text-violet-700'
                                : 'text-gray-600 hover:bg-purple-50 hover:text-purple-700'
                          )}
                          onClick={() => setIsOpen(false)}
                        >
                          <span className="flex items-center gap-1.5">
                            {item.name}
                            {item.path === '/tech-skills' && (
                              <span className="text-[10px] font-bold tracking-wide px-1.5 py-0.5 rounded-sm bg-amber-100 text-amber-700">
                                ADVANCED
                              </span>
                            )}
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                );
              }
              return (
                <Link
                  key={link.path}
                  to={link.path!}
                  className={classNames(
                    'block px-3 py-2 rounded-md text-sm font-semibold transition-colors',
                    isActivePath(link.path!)
                      ? 'bg-purple-50 text-purple-700'
                      : 'text-gray-600 hover:bg-purple-50 hover:text-purple-700'
                  )}
                  onClick={() => setIsOpen(false)}
                >
                  {link.shorthand}
                </Link>
              );
            })}
          </div>

          <div className="border-t border-gray-100 px-2 pt-2 pb-3 stack-y-0.5">
            {isLeaderOrAdmin && (
              <Link
                to="/admin/student-dashboard"
                className="flex items-center gap-2 px-3 py-2 rounded-md text-sm font-semibold text-amber-600 hover:bg-amber-50 hover:text-amber-700 transition-colors"
                onClick={() => setIsOpen(false)}
              >
                <ShieldCheck size={14} />
                Admin Dashboard
              </Link>
            )}
            <Link
              to="/profile"
              className="block px-3 py-2 rounded-md text-sm font-semibold text-gray-600 hover:bg-purple-50 hover:text-purple-700 transition-colors"
              onClick={() => setIsOpen(false)}
            >
              Profile
            </Link>
            <button
              onClick={() => { handleSignOut(); setIsOpen(false); }}
              className="flex items-center gap-2 w-full px-3 py-2 rounded-md text-sm font-semibold text-gray-600 hover:bg-red-50 hover:text-red-600 transition-colors"
            >
              <LogOut size={14} />
              Sign out
            </button>
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;