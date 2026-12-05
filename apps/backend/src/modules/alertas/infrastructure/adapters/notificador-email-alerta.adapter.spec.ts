import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ConsoleEmailServiceAdapter } from "../../../acesso/infrastructure/adapters/console-email-service.adapter";
import { ResendEmailServiceAdapter } from "../../../acesso/infrastructure/adapters/resend-email-service.adapter";
import { NotificadorEmailAlertaAdapter } from "./notificador-email-alerta.adapter";

describe("NotificadorEmailAlertaAdapter e método genérico enviarEmail (Camada A)", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("ConsoleEmailServiceAdapter.enviarEmail não registra corpo nem lista de e-mails no log", async () => {
    const logSpy = jest.spyOn(Logger.prototype, "log").mockImplementation();
    const consoleAdapter = new ConsoleEmailServiceAdapter();
    const notificador = new NotificadorEmailAlertaAdapter(consoleAdapter);

    await notificador.enviarNotificacaoAlerta(
      {
        destinatarios: [
          { nome: "Dra. Ana", email: "ana.sigilo@farmaubs.dev" },
          { nome: "Dr. João", email: "joao.sigilo@farmaubs.dev" },
        ],
        ubsNome: "UBS Centro",
        assunto: "[FarmaUBS] Alerta",
        corpoTexto: "CORPO_SECRETO_DO_EMAIL",
        corpoHtml: "<p>CORPO_SECRETO_DO_EMAIL</p>",
      },
      "evt-123",
    );

    expect(logSpy).toHaveBeenCalledTimes(1);
    const mensagem = String(logSpy.mock.calls[0][0]);
    expect(mensagem).toContain("destinatarios=2");
    expect(mensagem).toContain("referenciaId=evt-123");
    expect(mensagem).not.toContain("ana.sigilo@farmaubs.dev");
    expect(mensagem).not.toContain("joao.sigilo@farmaubs.dev");
    expect(mensagem).not.toContain("CORPO_SECRETO_DO_EMAIL");
  });

  it("ResendEmailServiceAdapter.enviarEmail envia para API HTTPS e não loga corpo nem e-mails", async () => {
    const logSpy = jest.spyOn(Logger.prototype, "log").mockImplementation();
    const fetchSpy = jest.spyOn(global, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
    } as Response);

    const resendAdapter = new ResendEmailServiceAdapter(
      new ConfigService({
        RESEND_API_KEY: "re_test_key_sigilosa",
        SMTP_FROM: "no-reply@farmaubs.com.br",
        EMAIL_TIMEOUT_MS: "8000",
      }),
    );
    const notificador = new NotificadorEmailAlertaAdapter(resendAdapter);

    await notificador.enviarNotificacaoAlerta(
      {
        destinatarios: [{ nome: "Dra. Ana", email: "ANA@farmaubs.dev" }],
        ubsNome: "UBS Centro",
        assunto: "[FarmaUBS] Alerta",
        corpoTexto: "TEXTO_ALERTA",
        corpoHtml: "<p>HTML_ALERTA</p>",
      },
      "evt-999",
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, init] = fetchSpy.mock.calls[0];
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      from: "no-reply@farmaubs.com.br",
      to: ["ana@farmaubs.dev"],
      subject: "[FarmaUBS] Alerta",
      text: "TEXTO_ALERTA",
      html: "<p>HTML_ALERTA</p>",
    });

    const mensagem = String(logSpy.mock.calls[0][0]);
    expect(mensagem).toContain("destinatarios=1");
    expect(mensagem).toContain("referenciaId=evt-999");
    expect(mensagem).not.toContain("ana@farmaubs.dev");
    expect(mensagem).not.toContain("TEXTO_ALERTA");
    expect(mensagem).not.toContain("re_test_key_sigilosa");
  });
});
