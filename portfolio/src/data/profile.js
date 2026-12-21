/**
 * Central personal profile configuration.
 * Edit this file to update your identity, bio, contact email, and GitHub username.
 */
export const profile = {
  name: 'Suham Dutta',
  initials: 'SD',
  tagline: 'Computer Science Enthusiast | Developer | Linux User',
  heroHeadline: 'Understanding systems. Building from first principles.',
  heroIntro:
    'Exploring how software meets hardware—from Linux environments and low-level C/C++ to clean, performant web interfaces.',
  status: {
    label: 'Status',
    value: 'Learning & Building',
    active: true,
  },
  systemSpec: {
    host: 'suham@linux',
    os: 'Linux (x86_64)',
    languages: 'C, C++, Python, JS',
    focus: 'Systems, CS & Web',
  },
  about: {
    lead: 'I am a computer science enthusiast who enjoys taking things apart to see how they actually work—and building them back up with intention.',
    paragraphs: [
      'My curiosity sits at the intersection of systems programming, Linux environments, and modern web development. Whether configuring a Linux workflow, writing C/C++ and Python, or crafting minimal interfaces, I care about clarity, efficiency, and understanding the underlying mechanics.',
      'This space serves as an evolving index of what I am learning, experimenting with, and building.',
    ],
    highlights: [
      { label: 'Environment', value: 'Linux-first workflow' },
      { label: 'Core Languages', value: 'C · C++ · Python' },
      { label: 'Approach', value: 'Minimalist & Curious' },
    ],
  },
  contact: {
    email: 'suham@disroot.org',
    emailIsPlaceholder: false,
    availabilityNote:
      'Open to conversations around computer science, Linux, open-source projects, and software development.',
  },
  github: {
    // Leave username empty ('') to show the offline/unlinked state without making API calls.
    // Set to your GitHub handle (e.g. 'suhamdutta') to enable cached public activity fetching.
    username: '',
    profileUrl: 'https://github.com/your-username', // Placeholder: update with your GitHub URL
    isPlaceholder: true,
  },
  meta: {
    title: 'Suham Dutta — Developer & Computer Science Enthusiast',
    description:
      'Personal portfolio of Suham Dutta: Computer Science Enthusiast, Developer, and Linux User exploring C, C++, Python, systems, and web development.',
    url: 'https://suham.is-not.cool/portfolio/',
  },
};
