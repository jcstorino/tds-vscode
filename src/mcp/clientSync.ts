import * as fs from "fs/promises";
import * as os from "os";
import * as path from "path";
import { McpServerInfo } from "./mcpTypes";
import { mcpLog } from "./mcpLogger";

const SERVER_NAME = "totvs-tds-test";

export async function syncClientConfigs(info: McpServerInfo): Promise<void> {
	await Promise.all([syncCodex(info), syncClaude(info)]);
}

async function syncCodex(info: McpServerInfo): Promise<void> {
	const file = path.join(os.homedir(), ".codex", "config.toml");
	try {
		const text = await fs.readFile(file, "utf8");
		const section = /(^\[mcp_servers\.totvs-tds-test\]\s*\r?\n)([\s\S]*?)(?=^\[|$(?![\s\S]))/m;
		const match = section.exec(text);
		if (!match || !/^url\s*=\s*"http:\/\/127\.0\.0\.1:\d+\/mcp"\s*$/m.test(match[2])) {
			mcpLog.warn(`Codex: existing ${SERVER_NAME} configuration not found or not a local TDS URL`);
			return;
		}
		const updated = text.replace(section, (_all, header: string, body: string) => header + body.replace(/^url\s*=\s*"http:\/\/127\.0\.0\.1:\d+\/mcp"\s*$/m, `url = "${info.url}"`));
		if (await fs.readFile(file, "utf8") !== text) throw new Error("configuration changed during update");
		await fs.writeFile(file, updated, "utf8");
		mcpLog.lifecycle(`Codex: ${SERVER_NAME} URL updated`);
	} catch (e) {
		mcpLog.error(`Codex: configuration update failed: ${e instanceof Error ? e.message : String(e)}`);
	}
}

async function syncClaude(info: McpServerInfo): Promise<void> {
	const file = path.join(os.homedir(), ".claude.json");
	try {
		const text = await fs.readFile(file, "utf8");
		const config = JSON.parse(text);
		const server = config.mcpServers?.[SERVER_NAME];
		if (!server || server.type !== "http" || !/^http:\/\/127\.0\.0\.1:\d+\/mcp$/.test(server.url)) {
			mcpLog.warn(`Claude: existing ${SERVER_NAME} configuration not found or not a local TDS URL`);
			return;
		}
		server.url = info.url;
		server.headers = { ...server.headers, Authorization: `Bearer ${info.token}` };
		if (await fs.readFile(file, "utf8") !== text) throw new Error("configuration changed during update");
		await fs.writeFile(file, JSON.stringify(config, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
		mcpLog.lifecycle(`Claude: ${SERVER_NAME} connection updated`);
	} catch (e) {
		mcpLog.error(`Claude: configuration update failed: ${e instanceof Error ? e.message : String(e)}`);
	}
}
