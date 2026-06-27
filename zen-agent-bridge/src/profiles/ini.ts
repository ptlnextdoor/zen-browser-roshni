import path from 'node:path';

export type IniSection = {
  name: string;
  values: Record<string, string>;
  line: number;
};

export type ParsedIni = {
  sections: IniSection[];
  warnings: string[];
};

export type ParsedProfile = {
  section: string;
  index: number;
  name: string;
  path: string;
  rawPath: string;
  isRelative: boolean;
  isDefault: boolean;
};

export function parseProfilesIni(source: string): ParsedIni {
  const sections: IniSection[] = [];
  const warnings: string[] = [];
  let current: IniSection | undefined;
  const text = source.replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/);

  lines.forEach((rawLine, offset) => {
    const lineNumber = offset + 1;
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) return;
    const section = line.match(/^\[([^\]]+)\]$/);
    if (section) {
      current = { name: section[1].trim(), values: {}, line: lineNumber };
      sections.push(current);
      return;
    }
    const equals = line.indexOf('=');
    if (equals < 1) {
      warnings.push(`Ignoring malformed line ${lineNumber}`);
      return;
    }
    if (!current) {
      warnings.push(`Ignoring key outside section at line ${lineNumber}`);
      return;
    }
    const key = line.slice(0, equals).trim();
    const value = line.slice(equals + 1).trim();
    if (!key) {
      warnings.push(`Ignoring empty key at line ${lineNumber}`);
      return;
    }
    current.values[key] = value;
  });

  return { sections, warnings };
}

export function profilesFromIni(ini: ParsedIni, profilesIniPath: string): ParsedProfile[] {
  const baseDir = path.dirname(profilesIniPath);
  const installDefaults = new Set(
    ini.sections
      .filter((section) => /^Install/i.test(section.name))
      .map((section) => section.values.Default)
      .filter((value): value is string => Boolean(value)),
  );

  return ini.sections
    .filter((section) => /^Profile\d+$/i.test(section.name))
    .map((section) => {
      const rawPath = section.values.Path ?? '';
      const isRelative = section.values.IsRelative !== '0';
      const resolvedPath = isRelative ? path.resolve(baseDir, rawPath) : path.resolve(rawPath);
      const index = Number(section.name.replace(/\D/g, ''));
      return {
        section: section.name,
        index: Number.isFinite(index) ? index : -1,
        name: section.values.Name || section.name,
        path: resolvedPath,
        rawPath,
        isRelative,
        isDefault: section.values.Default === '1' || installDefaults.has(rawPath),
      };
    })
    .filter((profile) => Boolean(profile.rawPath));
}
