import type {Db} from '../lib/db/index.ts';
import {areas, categoriasItem, empresas, recursos, reglas} from '../lib/db/schema.ts';
import type {Rubro} from '../rubros/tipos.ts';
import {clasesDe, Condicion, PlantillaTarea, Politicas, Vocabulario} from './reglas.ts';

/** Crea una empresa con la configuración de un rubro. Si algo de la configuración está mal, no crea nada. */
export async function instalarRubro(db: Db, r: Rubro, empresa: {codigo: string; nombre: string}): Promise<string> {
  const deAreas = new Set(r.areas.map((a) => a.clave));
  const deClases = new Set(clasesDe(r.vocabulario).map((c) => c.clave));
  const listas = r.reglas.map((x) => ({...x, condicion: Condicion.parse(x.condicion), tareas: x.tareas.map((t) => PlantillaTarea.parse(t))}));
  for (const t of listas.flatMap((x) => x.tareas)) if (!deAreas.has(t.area)) throw new Error(`La tarea «${t.clave}» usa un área que no existe: ${t.area}`);

  for (const x of listas) for (const c of x.condicion.clases ?? []) if (!deClases.has(c)) throw new Error(`La regla «${x.clave}» usa una clase que no existe: ${c}`);

  return db.transaction(async (tx) => {
    const [{id: empresaId}] = await tx.insert(empresas).values({
      codigo: empresa.codigo.toLowerCase(), nombre: empresa.nombre, rubro: r.clave,
      vocabulario: Vocabulario.parse(r.vocabulario), politicas: Politicas.parse(r.politicas),
    }).returning({id: empresas.id});
    const con = <T extends object>(filas: T[]) => filas.map((f, orden) => ({...f, empresaId, orden}));
    await tx.insert(areas).values(con(r.areas));
    await tx.insert(categoriasItem).values(con(r.categorias));
    if (r.recursos.length) await tx.insert(recursos).values(con(r.recursos));
    await tx.insert(reglas).values(con(listas));
    return empresaId;
  });
}
