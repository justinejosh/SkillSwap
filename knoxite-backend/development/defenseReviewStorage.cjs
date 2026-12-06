const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { S3Client, CreateBucketCommand, HeadBucketCommand, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");

const container = "knoxite-evidence-recovery-3";
const volume = "knoxite-evidence-data-recovery-3";
const image = "chrislusf/seaweedfs@sha256:bb05d66d2963b1cc48073190781c3dd29e2c4c88a2ae2986bf58e38c86d89c6e";
const port = "8339";
const endpoint = "http://127.0.0.1:" + port;
const bucket = "knoxite-recovery-3-evidence";
const label = "knoxite.synthetic.evidence";
const options = () => ({ abortSignal: AbortSignal.timeout(4000) });
const random = () => crypto.randomBytes(32).toString("hex");

async function defenseReviewStorage({ run, settings, directory, save, read, prepare }) {
  const identityPath = path.join(directory, "evidence-storage.private.json");
  const s3Path = path.join(directory, "evidence-s3.private.json");
  const docker = args => run("docker", args).trim();
  const containerExists = () => docker(["container", "ls", "-a", "--format", "{{.Names}}"]).split(/\r?\n/).includes(container);
  const volumeExists = () => docker(["volume", "ls", "--format", "{{.Name}}"]).split(/\r?\n/).includes(volume);
  if (!fs.existsSync(identityPath)) {
    if (!prepare || containerExists() || volumeExists() || fs.existsSync(s3Path) || settings.environment.REPORT_EVIDENCE_ENABLED === "true")
      throw new Error("Existing evidence configuration requires its matching private storage identity.");
    save(identityPath, { instanceId: settings.instanceId, accessKeyId: random(), secretAccessKey: random() });
  }
  const identity = read(identityPath);
  if (identity.instanceId !== settings.instanceId ||
      [identity.accessKeyId, identity.secretAccessKey].some(value => !/^[a-f0-9]{64}$/.test(value)))
    throw new Error("Private evidence identity does not belong to recovery-3.");
  const credentials = { accessKeyId: identity.accessKeyId, secretAccessKey: identity.secretAccessKey };
  const s3Config = { identities: [{ name: "recovery-3-test", credentials: [{
    accessKey: credentials.accessKeyId, secretKey: credentials.secretAccessKey,
  }], actions: ["Admin", "Read", "Write", "List"] }] };
  if (!fs.existsSync(s3Path)) {
    if (!prepare || containerExists()) throw new Error("Private evidence server configuration is missing.");
    save(s3Path, s3Config);
  } else if (JSON.stringify(read(s3Path)) !== JSON.stringify(s3Config)) {
    throw new Error("Private evidence server configuration changed.");
  }
  if (!volumeExists()) {
    if (!prepare || containerExists() || identity.containerId)
      throw new Error("Existing evidence volume is missing.");
    docker(["volume", "create", "--label", label + "=" + settings.instanceId, volume]);
  }
  const ownedVolume = JSON.parse(docker(["volume", "inspect", volume]))[0];
  if (ownedVolume.Labels?.[label] !== settings.instanceId || (identity.volumeCreatedAt && identity.volumeCreatedAt !== ownedVolume.CreatedAt))
    throw new Error("Evidence volume ownership mismatch.");
  if (!containerExists()) {
    if (!prepare || identity.containerId) throw new Error("Existing evidence container is missing.");
    docker(["run", "--detach", "--restart", "unless-stopped", "--pull", "never", "--name", container,
      "--label", label + "=" + settings.instanceId, "--publish", "127.0.0.1:" + port + ":8333",
      "--mount", "type=volume,source=" + volume + ",target=/data",
      "--mount", "type=bind,source=" + s3Path + ",target=/private-s3.json,readonly",
      image, "server", "-dir=/data", "-ip=127.0.0.1", "-ip.bind=127.0.0.1",
      "-s3", "-s3.ip.bind=0.0.0.0", "-s3.config=/private-s3.json"]);
  }
  const current = JSON.parse(docker(["inspect", "--type", "container", container]))[0];
  const bindings = Object.entries(current.HostConfig.PortBindings ?? {});
  if (current.Config.Labels?.[label] !== settings.instanceId || current.Config.Image !== image ||
      (identity.containerId && identity.containerId !== current.Id) || bindings.length !== 1 ||
      bindings[0][0] !== "8333/tcp" || bindings[0][1].length !== 1 ||
      bindings[0][1][0].HostIp !== "127.0.0.1" || bindings[0][1][0].HostPort !== port ||
      !current.Mounts.some(m => m.Type === "volume" && m.Name === volume && m.Destination === "/data" && m.RW) ||
      !current.Mounts.some(m => m.Type === "bind" && m.Destination === "/private-s3.json" && !m.RW &&
        m.Source.replaceAll("\\", "/").toLowerCase().endsWith(s3Path.replaceAll("\\", "/").slice(2).toLowerCase())))
    throw new Error("Evidence container ownership or topology mismatch.");
  if (!identity.containerId)
    save(identityPath, { ...identity, containerId: current.Id, volumeCreatedAt: ownedVolume.CreatedAt });
  if (!current.State.Running) docker(["start", current.Id]);

  const environment = {
    REPORT_EVIDENCE_ENABLED: "true", REPORT_EVIDENCE_S3_ENDPOINT: endpoint, REPORT_EVIDENCE_S3_BUCKET: bucket,
    REPORT_EVIDENCE_S3_REGION: "us-east-1", REPORT_EVIDENCE_S3_FORCE_PATH_STYLE: "true",
    REPORT_EVIDENCE_S3_ACCESS_KEY_ID: credentials.accessKeyId, REPORT_EVIDENCE_S3_SECRET_ACCESS_KEY: credentials.secretAccessKey,
    REPORT_EVIDENCE_PRIVACY_REVIEW_REFERENCE: "RECOVERY-3 SYNTHETIC TEST ONLY", REPORT_EVIDENCE_RETENTION_DAYS: "7",
  };
  if (settings.environment.REPORT_EVIDENCE_ENABLED === "true" &&
      Object.entries(environment).some(([key, value]) => settings.environment[key] !== value))
    throw new Error("Evidence settings differ from the owned loopback service.");
  const config = { endpoint, credentials, region: "us-east-1", forcePathStyle: true, maxAttempts: 1,
    requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED" };
  let client = new S3Client(config);
  async function ready(allowCreate) {
    for (let i = 0; i < 45; i++) {
      try {
        await client.send(new HeadBucketCommand({ Bucket: bucket }), options());
        return;
      } catch (error) {
        if (allowCreate && error.$metadata?.httpStatusCode === 404) {
          await client.send(new CreateBucketCommand({ Bucket: bucket }), options());
          return;
        } else if (error.$metadata?.httpStatusCode === 403) {
          throw new Error("Synthetic evidence credentials were rejected.");
        } else {
          await new Promise(resolve => setTimeout(resolve, 600));
        }
      }
    }
    throw new Error("The owned private evidence bucket is unavailable.");
  }
  try {
    await ready(prepare);
    const anon = await fetch(endpoint + "/" + bucket, { redirect: "error", signal: AbortSignal.timeout(4000) });
    if (anon.status !== 403) throw new Error("Anonymous bucket access was not denied.");
    if (prepare) {
      const probe = { Bucket: bucket, Key: "synthetic-probe/" + crypto.randomUUID() };
      await client.send(new PutObjectCommand({ ...probe, Body: Buffer.from("synthetic persistence check") }), options());
      try {
        const anonymousObject = await fetch(endpoint + "/" + bucket + "/" + probe.Key, { redirect: "error", signal: AbortSignal.timeout(4000) });
        if (anonymousObject.status !== 403) throw new Error("Anonymous evidence object access was not denied.");
        const wrong = new S3Client({ ...config, credentials: { accessKeyId: random(), secretAccessKey: random() } });
        try {
          let status;
          try {
            const read = await wrong.send(new GetObjectCommand(probe), options());
            read.Body?.destroy();
          } catch (error) { status = error.$metadata?.httpStatusCode; }
          if (status !== 403) throw new Error("Unrecognized evidence credentials were not rejected.");
        } finally { wrong.destroy(); }
        client.destroy();
        docker(["restart", current.Id]);
        client = new S3Client(config);
        await ready(false);
        const read = await client.send(new GetObjectCommand(probe), options());
        if (await read.Body.transformToString() !== "synthetic persistence check")
          throw new Error("Synthetic evidence did not survive a storage restart.");
      } finally {
        await ready(false);
        await client.send(new DeleteObjectCommand(probe), options());
      }
    }
  } finally { client.destroy(); }
  return environment;
}

module.exports = { defenseReviewStorage };
