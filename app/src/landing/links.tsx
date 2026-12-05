// The repository is currently private.
export const SOURCE_URL = 'https://github.com/SkinnyLadd/LumaLab';

export function StudioLink({ primary = false }: { primary?: boolean }) {
  return (
    <a className={primary ? 'studio-link studio-link-primary' : 'studio-link'} href="studio/">
      Open the studio
      {primary && <span aria-hidden="true">↗</span>}
    </a>
  );
}
