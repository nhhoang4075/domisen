import { getToken, lock } from "../auth.ts";
import { chooseFont, FONT_LABELS, useFont, type FontChoice } from "../font.ts";
import type { HouseView } from "../houseState.ts";
import { Icon } from "../icons.tsx";
import { chooseMotion, useMotion } from "../motion.ts";
import { PageHead, Panel, Row, Seg, Switch, Tag } from "../ui.tsx";
import { BoardsPanel } from "./BoardsPanel.tsx";
import { CardsPanel, ExperimentPanel } from "./Cards.tsx";
import { DevicesPanel } from "./DevicesPanel.tsx";
import { PinForm } from "./PinForm.tsx";
import { PushPanel } from "./PushPanel.tsx";
import { ThemeSwitch } from "./ThemeSwitch.tsx";

function FontSwitch() {
  const font = useFont();
  return <Seg value={font} label="Kiểu chữ" options={(Object.keys(FONT_LABELS) as FontChoice[]).map((id) => ({ id, label: FONT_LABELS[id] }))} onChange={chooseFont} />;
}

function MotionSwitch() {
  const motion = useMotion();
  return <Switch on={motion === "reduced"} label="Giảm chuyển động" onChange={(on) => chooseMotion(on ? "reduced" : "auto")} />;
}

export function Settings({ view }: { view: HouseView }) {
  const locked = getToken() !== "";
  return (
    <>
      <PageHead title="Cài đặt" sub="Bo mạch, thẻ từ, thông báo, giao diện." />
      <div className="grid2">
        <div className="stack">
          <BoardsPanel view={view} />
          <CardsPanel lastCard={view.lastCard} />
          {locked && <DevicesPanel />}
        </div>
        <div className="stack">
          <Panel title="Giao diện">
            <Row name="Màu giao diện">
              <ThemeSwitch />
            </Row>
            <Row name="Kiểu chữ">
              <FontSwitch />
            </Row>
            <Row name="Giảm chuyển động">
              <MotionSwitch />
            </Row>
          </Panel>
          <PushPanel />
          <Panel title="Bảo mật">
            {locked ? (
              <>
                <PinForm />
                <Row className="noline" name="Khóa lại" sub="Lần sau phải nhập PIN">
                  <button type="button" className="btn ghost sm" onClick={lock}>
                    <Icon name="away" size={14} />
                    Khóa ngay
                  </button>
                </Row>
              </>
            ) : (
              <Row className="noline" name="Khóa bằng PIN" sub="Chưa bật. Đặt ACCESS_PIN trong server/.env">
                <Tag tone="warn">Chưa khóa</Tag>
              </Row>
            )}
          </Panel>
          <ExperimentPanel active={view.alerts.some((a) => a.id === "gas-demo")} />
        </div>
      </div>
    </>
  );
}
