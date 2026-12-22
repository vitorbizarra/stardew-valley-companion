import { useState } from "react";
import { BundleChecklist, useBundleProgress } from "../components/BundleChecklist.tsx";
import { Icon } from "../components/Icon.tsx";
import { Check, Loading, PageTitle, Panel, RefLink } from "../components/ui.tsx";
import { useBundles, useCompanion } from "../lib/store.tsx";

const ROOMS = ["Crafts Room", "Pantry", "Fish Tank", "Boiler Room", "Bulletin Board", "Vault", "Abandoned Joja Mart"];

export function Community() {
  const { game, farmBundles } = useCompanion();
  const { done } = useBundleProgress();
  const [hideDone, setHideDone] = useState(false);
  const bundles = useBundles();
  if (!bundles) return <Loading />;
  return (
    <div className="flex flex-col gap-3">
      <PageTitle aside={<span>{bundles.filter(done).length} of {bundles.length} bundles</span>}>Community Center</PageTitle>
      <p className="text-[0.9em] text-ink-soft">
        {farmBundles
          ? `Read from ${game.snapshot?.farm ? `${game.snapshot.farm} Farm's` : "your"} latest save. Tick what you donate today; the save catches up when you sleep.`
          : "Standard bundles. Tick what you have donated; farms created with remixed bundles ask for other items."}
      </p>
      <Check label="Hide finished bundles" checked={hideDone} onChange={setHideDone} />
      {ROOMS.map((room) => {
        const inRoom = bundles.filter((b) => b.data.room === room);
        const shown = inRoom.filter((b) => !hideDone || !done(b));
        if (shown.length === 0) return null;
        return (
          <Panel key={room} title={room} action={<span>{inRoom.filter(done).length}/{inRoom.length}</span>}>
            <div className="flex flex-col gap-3">
              {shown.map((bundle) => (
                <section key={bundle.id}>
                  <h3 className="mb-1 flex items-center gap-1.5">
                    <Icon name="bundle" size={16} /> <RefLink to={bundle} />
                    {done(bundle) && <span className="text-leaf-dark">Complete</span>}
                  </h3>
                  <BundleChecklist bundle={bundle} />
                </section>
              ))}
            </div>
          </Panel>
        );
      })}
    </div>
  );
}
