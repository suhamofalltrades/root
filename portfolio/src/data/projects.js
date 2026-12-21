export const projects = [
  {
    id: 'portfolio-world',
    title: 'Portfolio world',
    description: 'An interactive landscape with a road network, a color-driven weather system, and a quieter reading mode.',
    category: 'Web',
    technologies: ['JavaScript', 'Three.js', 'WebGL'],
    notes: 'The road centerlines feed navigation, the minimap, and surface grip. The site runs directly in the browser using native ES modules.',
    status: 'Interactive',
  },
  {
    id: 'field-journal',
    title: 'A small publishing system',
    description: 'The journal indexes HTML posts as they’re added and exposes the same entries through a lightweight JSON endpoint.',
    category: 'Tooling',
    technologies: ['Node.js', 'Python', 'HTML'],
    notes: 'Posts stay readable as individual files. The live index reads the content directory, with a static manifest for deployments that only serve files.',
    liveUrl: './blog.html',
    status: 'Live',
  },
];
