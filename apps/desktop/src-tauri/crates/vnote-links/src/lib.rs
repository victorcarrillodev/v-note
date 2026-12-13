//! Lectura segura de una liga web (spec 010, RF-5/RF-6). Solo `https`, solo direcciones IP públicas
//! (se filtran al resolver el DNS, así que cada redirección y cada conexión quedan cubiertas),
//! con tiempo, redirecciones y tamaño máximos.
use std::io::Read;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use std::time::Duration;
use ureq::config::Config;
use ureq::unversioned::resolver::{DefaultResolver, ResolvedSocketAddrs, Resolver};
use ureq::unversioned::transport::{DefaultConnector, NextTimeout};
use ureq::http::Uri;
use ureq::{Agent, Error, ResponseExt};

pub const MAX_PAGE: u64 = 512 * 1024;
pub const MAX_IMAGE: u64 = 2 * 1024 * 1024;
const IMAGE_TYPES: [&str; 4] = ["image/png", "image/jpeg", "image/webp", "image/gif"];

pub enum Kind { Page, Image }

pub struct Fetched { pub final_url: String, pub content_type: String, pub body: Vec<u8> }

fn public_v4(a: Ipv4Addr) -> bool {
    let o = a.octets();
    !(a.is_unspecified() || a.is_loopback() || a.is_private() || a.is_link_local() || a.is_broadcast() || a.is_multicast()
        || (o[0] == 100 && (64..=127).contains(&o[1])) || o[0] >= 240 || (o[0] == 192 && o[1] == 0 && o[2] == 0) || (o[0] == 198 && (o[1] == 18 || o[1] == 19)))
}

fn public_v6(a: Ipv6Addr) -> bool {
    if let Some(v4) = a.to_ipv4_mapped() { return public_v4(v4); }
    let s = a.segments();
    !(a.is_unspecified() || a.is_loopback() || a.is_multicast() || (s[0] & 0xfe00) == 0xfc00 || (s[0] & 0xffc0) == 0xfe80 || (s[0] == 0x2001 && s[1] == 0x0db8) || (s[0] == 0x0064 && s[1] == 0xff9b))
}

pub fn is_public_ip(ip: IpAddr) -> bool {
    match ip { IpAddr::V4(a) => public_v4(a), IpAddr::V6(a) => public_v6(a) }
}

/// Resuelve con el DNS del sistema y descarta lo que no sea público: la conexión usa justo estas direcciones (sin carrera de DNS).
#[derive(Debug, Default)]
struct PublicOnly(DefaultResolver);

impl Resolver for PublicOnly {
    fn resolve(&self, uri: &Uri, config: &Config, timeout: NextTimeout) -> Result<ResolvedSocketAddrs, Error> {
        let all = self.0.resolve(uri, config, timeout)?;
        let mut out = self.empty();
        for a in all.iter().filter(|a| is_public_ip(a.ip())) { out.push(*a); }
        if out.is_empty() { Err(Error::HostNotFound) } else { Ok(out) }
    }
}

fn agent() -> Agent {
    let config = Config::builder()
        .https_only(true)
        .max_redirects(3)
        .timeout_global(Some(Duration::from_secs(8)))
        .user_agent("Mozilla/5.0 (compatible; link preview)")
        .build();
    Agent::with_parts(config, DefaultConnector::default(), PublicOnly::default())
}

pub fn fetch(url: &str, kind: Kind) -> Result<Fetched, String> {
    let max = match kind { Kind::Page => MAX_PAGE, Kind::Image => MAX_IMAGE };
    let accept = match kind { Kind::Page => "text/html,application/xhtml+xml", Kind::Image => "image/png,image/jpeg,image/webp,image/gif" };
    let resp = agent().get(url).header("Accept", accept).call().map_err(|e| e.to_string())?;
    let content_type = resp.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or("").split(';').next().unwrap_or("").trim().to_ascii_lowercase();
    let ok = match kind { Kind::Page => content_type == "text/html" || content_type == "application/xhtml+xml", Kind::Image => IMAGE_TYPES.contains(&content_type.as_str()) };
    if !ok { return Err(format!("tipo no admitido: {content_type}")); }
    let final_url = resp.get_uri().to_string();
    let mut body = Vec::new();
    resp.into_body().into_reader().take(max).read_to_end(&mut body).map_err(|e| e.to_string())?;
    Ok(Fetched { final_url, content_type, body })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rechaza_direcciones_no_publicas() {
        for ip in ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "2001:db8::1"] {
            assert!(!is_public_ip(ip.parse().unwrap()), "{ip}");
        }
    }

    #[test]
    fn admite_direcciones_publicas() {
        for ip in ["8.8.8.8", "172.32.0.1", "100.63.0.1", "2606:4700:4700::1111"] { assert!(is_public_ip(ip.parse().unwrap()), "{ip}"); }
    }

    #[test]
    fn no_conecta_a_hosts_locales_ni_a_http() {
        assert!(fetch("https://localhost/", Kind::Page).is_err());
        assert!(fetch("https://127.0.0.1/", Kind::Page).is_err());
        assert!(fetch("http://example.com/", Kind::Page).is_err());
    }
}
