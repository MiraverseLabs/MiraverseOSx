import net from 'node:net';

for (const port of [3000, 5000, Number(process.env.MIRAVERSE_SIGNALR_PORT || 5005)]) {
  const server = net.createServer();
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen({ port, host: '::', exclusive: true }, resolve);
    });
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  } catch (error) {
    console.error(`Cannot start MiraverseOSx: port ${port} is unavailable (${error.message}). Stop the conflicting service and retry.`);
    process.exitCode = 1;
    break;
  }
}