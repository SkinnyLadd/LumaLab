const lighting = /* glsl */ `
  uniform int uShadingModel;
  uniform vec3 uBaseColour;
  uniform vec3 uSkyFill;
  uniform vec3 uGroundFill;
  uniform float uShininess;
  uniform float uSpecular;

  struct MainLight {
    vec3 position;
    vec3 direction;
    int type;
    vec3 colour;
    float intensity;
    float coneCos;
    float penumbraCos;
  };
  uniform MainLight uMainLight;

  vec3 shadeSurface(vec3 viewPosition, vec3 N) {
    // N, L and V are all in camera space. A w of 0 rotates the directional
    // axis without translating it. Negate the ray axis to point toward the light.
    vec3 axis = (viewMatrix * vec4(uMainLight.direction, 0.0)).xyz;
    vec3 L = -axis;
    float attenuation = 1.0;
    if (uMainLight.type != 2) {
      vec3 toLight = (viewMatrix * vec4(uMainLight.position, 1.0)).xyz - viewPosition;
      L = normalize(toLight);
      attenuation = 1.0 / max(dot(toLight, toLight), 0.01);
      if (uMainLight.type == 0) {
        // The dot product is the cosine between the light ray and the axis.
        // Blend across the same inner and outer cone angles as the SpotLight.
        attenuation *= smoothstep(uMainLight.coneCos, uMainLight.penumbraCos, dot(-L, axis));
      }
    }

    vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
    vec3 fill = mix(uGroundFill, uSkyFill, 0.5 + 0.5 * dot(N, up));
    float diffuse = max(dot(N, L), 0.0);
    float specular = 0.0;
    if (diffuse > 0.0) {
      vec3 V = normalize(-viewPosition);
      vec3 halfway = L + V;
      vec3 H = halfway * inversesqrt(max(dot(halfway, halfway), 0.000001));
      // Blinn–Phong peaks when the normal meets the halfway direction.
      // A larger exponent narrows the highlight. Unlit faces have no specular.
      specular = uSpecular * pow(max(dot(N, H), 0.0), uShininess);
    }
    // Linear-light sum of hemisphere fill, Lambert diffuse (albedo / pi)
    // and a light-coloured specular highlight.
    vec3 direct = uMainLight.colour * uMainLight.intensity * attenuation;
    return uBaseColour * (fill + direct * diffuse) * 0.318309886 + direct * specular;
  }
`;

export const vertexShader = /* glsl */ `
  ${lighting}
  varying vec3 vViewPosition;
  varying vec3 vViewNormal;
  varying vec3 vGouraudColour;

  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = viewPosition.xyz;
    vViewNormal = normalize(normalMatrix * normal);
    // Gouraud interpolates lit vertex colours. A highlight between vertices
    // can be weakened or missed because no vertex samples its peak.
    vGouraudColour = vec3(0.0);
    if (uShadingModel == 1) {
      vGouraudColour = shadeSurface(vViewPosition, vViewNormal);
    }
    gl_Position = projectionMatrix * viewPosition;
  }
`;

export const fragmentShader = /* glsl */ `
  ${lighting}
  varying vec3 vViewPosition;
  varying vec3 vViewNormal;
  varying vec3 vGouraudColour;

  void main() {
    vec3 colour = vGouraudColour;
    if (uShadingModel != 1) {
      // Phong renormalizes the interpolated normal and lights every pixel.
      vec3 N = normalize(vViewNormal);
      if (uShadingModel == 0) {
        // The two view-space position derivatives lie in the triangle's plane.
        // Their cross product gives its face normal for flat shading.
        N = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
      }
      colour = shadeSurface(vViewPosition, N);
    }
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
