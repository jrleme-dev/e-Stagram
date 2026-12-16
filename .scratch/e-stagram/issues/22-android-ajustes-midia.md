# 22 — Android: foto ampliada, câmera ou galeria, carregamento dos botões
Sem mudança de banco. Visualizador só usa imagens já carregadas e tokens de cor. A foto da câmera vai para `cache/publicar/` (FileProvider restrito), é reprocessada como qualquer imagem (WebP, sem EXIF) e o temporário é apagado ao terminar.
