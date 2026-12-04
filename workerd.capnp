using Workerd = import "/workerd/workerd.capnp";

const config :Workerd.Config = (
  services = [
    (
      name = "internet",
      network = (
        allow = ["public"],
        deny = ["private", "local"],
        tlsOptions = (
          trustBrowserCas = true
        )
      )
    ),
    (
      name = "siteproxy",
      worker = (
        compatibilityDate = "2026-11-20",
        modules = [
          (name = "worker.js", esModule = embed "worker.js")
        ],
        bindings = [
          (name = "token_prefix", fromEnvironment = "SITEPROXY_TOKEN_PREFIX")
        ]
      )
    )
  ],
  sockets = [
    (
      name = "http",
      address = "127.0.0.1:5006",
      http = (),
      service = "siteproxy"
    )
  ]
);
